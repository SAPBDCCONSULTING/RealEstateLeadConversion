import 'reflect-metadata';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { normalizePhone, parseAedBudget, resolveUaeProject } from '../src/modules/market/uae';
import { AIService } from '../src/modules/ai/ai.service';
import { UaeController, UaeSessionGuard } from '../src/modules/uae/uae.controller';

test('AED budgets normalize values and ranges without mistaking bedrooms and dates for budgets', () => {
  for (const text of ['AED 2 million','2m AED','2,000,000 dirhams','AED 2,000,000','budget is 2000000','AED ٢٠٠٠٠٠٠']) assert.equal(parseAedBudget(text)?.budgetMax, 2000000, text);
  assert.equal(parseAedBudget('1.5–2 million AED')?.budgetMin,1500000);
  assert.equal(parseAedBudget('AED 1.5m to 2m')?.budgetMax,2000000);
  assert.equal(parseAedBudget('I want 2 bedrooms, handover in 2028'), undefined);
  assert.equal(parseAedBudget('AED 750k')?.budgetMax,750000);
});
test('UAE phone normalization retains international E.164 and rejects junk', () => {
  for (const phone of ['0501234567','501234567','+971 50 123 4567','00971501234567']) assert.equal(normalizePhone(phone),'+971501234567');
  assert.equal(normalizePhone('+44 7700 900123'),'+447700900123');
  assert.throws(()=>normalizePhone('abc'));
});
test('project routing rejects a different tenant before creating any contact',async()=>{
  const prisma:any={project:{findUnique:async()=>({id:'project',tenantId:'emaar'})}};
  await assert.rejects(resolveUaeProject(prisma,'damac','project'),/does not belong/);
  assert.deepEqual(await resolveUaeProject(prisma,undefined,'project'),{tenantId:'emaar',projectId:'project'});
});
test('fallback extraction retains existing facts, parses Dubai preference and latest buyer budget',async()=>{
  const ai=new AIService({get:(_key:string,fallback:any)=>fallback} as any);
  const profile=await ai.extractQualificationData([{role:'user',content:'My budget is AED 1m'},{role:'assistant',content:'AED 7m penthouse'},{role:'user',content:'Actually AED 2.5m, 2 bedrooms off-plan in Business Bay with mortgage'}],{purpose:'INVESTMENT'});
  assert.equal(profile.budgetMax,2500000);assert.equal(profile.propertyPreference,'OFF_PLAN');assert.equal(profile.preferredLocation,'Business Bay');assert.equal(profile.purpose,'INVESTMENT');
});
test('model truncation and empty replies get review flags',async()=>{
  const ai=new AIService({get:(_key:string,fallback:any)=>fallback} as any);
  (ai as any).openai={chat:{completions:{create:async()=>({choices:[{message:{content:'Partial'},finish_reason:'length'}]})}}};
  assert.equal((await ai.generateReply({messages:[]})).qualityFlag,'TRUNCATED');
  (ai as any).openai.chat.completions.create=async()=>({choices:[{message:{content:''}}]});
  assert.equal((await ai.generateReply({messages:[]})).qualityFlag,'EMPTY_MODEL_REPLY');
});
test('UAE operations enforce tenant scope and mortgage consent',async()=>{
  const controller=new UaeController({lead:{findFirst:async()=>({id:'lead',tenantId:'emaar'})}} as any);
  const req={user:{id:'user',role:'CUSTOMER_ADMIN',tenantId:'emaar'}};
  await assert.rejects(controller.leads(req,'damac'),/Forbidden/);
  await assert.rejects(controller.mortgage(req,'lead',{consent:false,monthlyIncome:10000,propertyValue:2000000,downPayment:500000}),/consent/);
});
test('UAE session guard rejects missing and invalid bearer tokens',async()=>{
  const guard=new UaeSessionGuard({verifyAsync:async()=>{throw Error('bad token');}} as any,{} as any);
  const context=(headers:any)=>({switchToHttp:()=>({getRequest:()=>({headers})})}) as any;
  await assert.rejects(guard.canActivate(context({})),/Unauthorized/);
  await assert.rejects(guard.canActivate(context({authorization:'Bearer invalid'})),/Unauthorized/);
});

import { requestsViewing } from '../src/modules/market/buyer-language';
import { isOptOut, wantsHuman, shouldExtract } from '../src/modules/guardrails/guardrails.service';

test('Arabic and Hindi buyer requests enter the booking, qualification and handoff paths', () => {
  for (const text of ['أريد حجز زيارة', 'साइट विज़िट बुक करें']) assert.ok(requestsViewing(text));
  for (const text of ['إلغاء الاشتراك', 'संदेश बंद करें']) assert.ok(isOptOut(text));
  for (const text of ['أريد التحدث مع مستشار', 'मुझे सलाहकार से बात करनी है']) assert.ok(wantsHuman(text));
  for (const text of ['ميزانيتي مليون درهم', 'मेरा बजट बीस लाख है']) assert.ok(shouldExtract(text));
  assert.equal(requestsViewing('ما هي رسوم الخدمة؟'), false);
});
