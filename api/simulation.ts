import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { directorInstruction, isRole, parseSimulation, resolveAction, SIM_SCHEMA, type PlayerRole, type SimEnvelope, type SimState } from '../src/data/dynamicSimulation.js';

const MAX_BODY = 24_000;
const MAX_TURNS = 40;
const TTL = 30 * 60 * 1000;
type SignedState = {sessionId:string;role:PlayerRole;turn:number;state:SimState;expires:number};
function signature(payload:string,secret:string) {
  return createHmac('sha256',secret).update(payload).digest('base64url');
}
function seal(value:SignedState,secret:string):string {
  const p=Buffer.from(JSON.stringify(value)).toString('base64url');
  return p+'.'+signature(p,secret);
}
function unseal(token:unknown,secret:string):SignedState {
  if(typeof token!=='string'||token.length>MAX_BODY) throw new Error('Invalid session');
  const [p,s,...rest]=token.split('.');
  if(!p||!s||rest.length) throw new Error('Invalid session');
  const a=Buffer.from(s),b=Buffer.from(signature(p,secret));
  if(a.length!==b.length||!timingSafeEqual(a,b)) throw new Error('Invalid session signature');
  const v=JSON.parse(Buffer.from(p,'base64url').toString('utf8')) as SignedState;
  if(!isRole(v.role)||typeof v.sessionId!=='string'||!Number.isInteger(v.turn)||v.turn<0||v.turn>=MAX_TURNS||v.expires<Date.now()) throw new Error('Session expired or invalid');
  return {...v,state:parseSimulation(v.state)};
}
function reply(res:ServerResponse,status:number,body:unknown) {
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.end(JSON.stringify(body));
}
async function readBody(req:IncomingMessage):Promise<Record<string,unknown>> {
  const existing=(req as IncomingMessage & {body?:unknown}).body;
  let body:unknown=existing;
  if(existing===undefined) {
    let raw='';
    for await(const chunk of req) {
      raw+=String(chunk);
      if(Buffer.byteLength(raw)>MAX_BODY) throw new Error('Request too large');
    }
    body=JSON.parse(raw);
  } else if(typeof existing==='string') body=JSON.parse(existing);
  if(!body||typeof body!=='object'||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body))>MAX_BODY) throw new Error('Invalid request body');
  return body as Record<string,unknown>;
}
const localRate = new Map<string,{count:number;until:number}>();
function admit(key:string):boolean {
  const now=Date.now();
  if(localRate.size>1000) for(const [k,v] of localRate) if(v.until<now) localRate.delete(k);
  if(localRate.size>1500&&!localRate.has(key)) return false;
  const v=localRate.get(key);
  if(!v||v.until<now) {localRate.set(key,{count:1,until:now+60_000});return true;}
  return ++v.count<=12;
}
function originAllowed(req:IncomingMessage):boolean {
  const origin=req.headers.origin;
  const hosts=[process.env.APP_URL,process.env.VERCEL_URL,process.env.VERCEL_BRANCH_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL];
  if(process.env.NODE_ENV!=='production'&&!process.env.VERCEL) hosts.push('http://localhost:3000','http://127.0.0.1:3000');
  return typeof origin==='string' && hosts.some(v=>{
    if(!v)return false;
    try{return new URL(v.includes('://')?v:'https://'+v).origin===origin;}catch{return false;}
  });
}
export default async function handler(req:IncomingMessage,res:ServerResponse) {
  if(req.method!=='POST') {res.setHeader('Allow','POST');return reply(res,405,{error:'Use POST.'});}
  if(!originAllowed(req)) return reply(res,403,{error:'Request origin is not allowed.'});
  // Require an operator-configured access code; an origin check alone is not authentication.
  const apiKey=process.env.GEMINI_API_KEY?.trim();
  const access=process.env.SIM_ACCESS_CODE?.trim();
  if(!apiKey||!access) return reply(res,503,{error:'Configure GEMINI_API_KEY and SIM_ACCESS_CODE on the server.'});
  const provided=req.headers['x-sim-access'];
  const a=Buffer.from(typeof provided==='string'?provided:''), b=Buffer.from(access);
  if(a.length!==b.length||!timingSafeEqual(a,b)) return reply(res,401,{error:'Enter the simulation access code.'});
  const ip=String(req.headers['x-vercel-forwarded-for']??req.socket.remoteAddress??'unknown').slice(0,128);
  if(!admit(ip)) return reply(res,429,{error:'Too many requests. Try again in a minute.'});
  const secret=createHmac('sha256',apiKey).update('uhf-dynamic-simulation-v1').digest('hex');
  let role:PlayerRole,sessionId:string,turn:number,previous:SimState|null=null,action:string;
  try {
    const body=await readBody(req);
    if(body.mode==='start') {
      if(!isRole(body.role)) throw new Error('Choose a valid player role');
      role=body.role;sessionId=randomUUID();turn=0;
      action='START: create a fresh fictional episode. Variation seed: '+sessionId;
    } else if(body.mode==='turn') {
      const signed=unseal(body.token,secret);
      role=signed.role;sessionId=signed.sessionId;turn=signed.turn+1;previous=signed.state;
      action=resolveAction(previous,body.actionId,body.text);
    } else throw new Error('Invalid request mode');
  }catch(e){return reply(res,400,{error:e instanceof Error?e.message:'Invalid request'});}
  const model=process.env.GEMINI_SIM_MODEL?.trim()||'gemini-3.5-flash-lite';
  const requestId=randomUUID().slice(0,12);
  const fail=(code:string,message:string,status=502,upstream?:number)=>{
    // Log only bounded diagnostic codes, never keys, prompts, user text, or raw provider messages.
    console.warn('simulation_generation_failed', {requestId,code,upstream});
    return reply(res,status,{error:message+' (Ref: '+requestId+')',code,requestId});
  };
  try {
    const ai=new GoogleGenAI({apiKey});
    const response=await ai.models.generateContent({
      model,
      contents:JSON.stringify({turn,previous,action}),
      config:{
        systemInstruction:directorInstruction(role)+' Return at least one cast member and one indicator. For an ongoing episode, provide one to four choices. Keep all fields concise.',
        responseMimeType:'application/json',
        responseJsonSchema:SIM_SCHEMA,
        maxOutputTokens:4096
      }
    });
    const finish=String(response.candidates?.[0]?.finishReason??'');
    if(finish==='MAX_TOKENS') return fail('OUTPUT_LIMIT','Gemini reached its output limit. Try generating again.');
    if(['SAFETY','BLOCKLIST','PROHIBITED_CONTENT','SPII','RECITATION'].includes(finish)||response.promptFeedback?.blockReason) {
      return fail('CONTENT_BLOCKED','Gemini declined this scene. Try a different fictional action.',422);
    }
    let state:SimState;
    try {
      state=parseSimulation(JSON.parse(response.text??''));
    } catch {
      return fail('INVALID_SCENE','Gemini returned an incomplete or invalid scene. Please retry.');
    }
    if(turn>=MAX_TURNS-1) {state.ended=true;state.choices=[];}
    const token=seal({sessionId,role,turn,state,expires:Date.now()+TTL},secret);
    const result:SimEnvelope={sessionId,role,turn,state,token,model};
    return reply(res,200,result);
  } catch(err) {
    const candidate=err as {status?:unknown;statusCode?:unknown;code?:unknown}|null;
    const raw=candidate?.status??candidate?.statusCode??candidate?.code;
    const n=typeof raw==='number'?raw:typeof raw==='string'&&/^\d{3}$/.test(raw)?Number(raw):0;
    if(n===429) return fail('QUOTA_LIMIT','Gemini quota or rate limit reached. Check Google AI Studio usage and billing.',429,n);
    if(n===401||n===403) return fail('KEY_OR_PERMISSION','Gemini rejected the server API key or project permissions. Check Google AI Studio.',502,n);
    if(n===404) return fail('MODEL_UNAVAILABLE','The configured Gemini model is not available to this API project. Check GEMINI_SIM_MODEL.',502,n);
    if(n===400) return fail('INVALID_MODEL_REQUEST','Gemini rejected the model request or API configuration. Check the server logs.',502,n);
    if(n===503||n===504) return fail('PROVIDER_BUSY','Gemini is temporarily unavailable. Try again later.',503,n);
    return fail('GENERATION_FAILED','Gemini generation failed. Check the server logs using this reference.',502,n||undefined);
  }
}
