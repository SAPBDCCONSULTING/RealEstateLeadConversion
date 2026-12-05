// Actual conversation/qualification/visit services against a transaction that always rolls back.
// AI, WhatsApp, CRM and queue edges are simulated; no external messages or model calls.
require('reflect-metadata');require('dotenv').config();
const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');
const {ChatService}=require('../apps/api/dist/modules/conversation/chat.service');
const {ConversationService}=require('../apps/api/dist/modules/conversation/conversation.service');
const {ConversationController}=require('../apps/api/dist/modules/conversation/conversation.controller');
const {GuardrailsService}=require('../apps/api/dist/modules/guardrails/guardrails.service');
const {KnowledgeService}=require('../apps/api/dist/modules/knowledge/knowledge.service');
const {AIService}=require('../apps/api/dist/modules/ai/ai.service');
const {QualificationService}=require('../apps/api/dist/modules/qualification/qualification.service');
const {VisitService}=require('../apps/api/dist/modules/visit/visit.service');
const db=new PrismaClient();const rollback=Error('ROLLBACK_VERIFICATION');
(async()=>{
  try {
    await db.$transaction(async tx=>{
      const config={get:(_key,fallback)=>fallback};
      const messaging={sendText:async()=>({success:true,messageId:'verification'})};
      const queue={add:async()=>({id:'verification'}),getJob:async()=>null};
      const crm={triggerHotLeadAlert:async()=>{},syncLeadLifecycle:async()=>({success:true,simulated:true})};
      const conversations=new ConversationService(tx);
      const visits=new VisitService(tx,config,messaging,queue);
      const ai=new AIService(config);
      const qualification=new QualificationService(tx,ai,crm);
      const chat=new ChatService(tx,new GuardrailsService(),conversations,new KnowledgeService(tx),ai,qualification,visits);
      const admin=new ConversationController(conversations,messaging);
      const sessionId=`verification_${Date.now()}`;
      const base={sessionId,tenantId:'uae_emaar',projectId:'uae_emaar_project_1',name:'Verification Buyer'};
      const hello=await chat.processWidgetMessage({...base,message:'Hello'});assert.match(hello.reply,/AI sales assistant/);
      const budget=await chat.processWidgetMessage({...base,message:'My budget is AED 2.5 million. I want 2 bedrooms off-plan in Business Bay for investment with mortgage next month.'});
      const profile=await tx.qualificationProfile.findUniqueOrThrow({where:{leadId:budget.leadId}});
      assert.equal(profile.budgetMax,2500000);assert.equal(profile.propertyPreference,'OFF_PLAN');assert.equal(profile.preferredLocation,'Business Bay');assert.equal(profile.financingStatus,'LOAN_NEEDED');
      const viewing=await chat.processWidgetMessage({...base,message:'Please book a site visit'});
      assert.equal(viewing.state,'VISIT_PROPOSAL');
      const request=await tx.visitRequest.findFirstOrThrow({where:{leadId:budget.leadId}});assert.equal(request.status,'PENDING_CONFIRMATION');
      await admin.handOff(budget.conversationId);
      const paused=await chat.processWidgetMessage({...base,message:'Please share the details'});assert.equal(paused.reply,'');
      await admin.addMessage(budget.conversationId,{direction:'OUTBOUND',sender:'SALESPERSON',content:'Your consultant is here to help.'});
      const history=await chat.getSessionHistory(sessionId);assert.ok(history.some(m=>m.sender==='SALESPERSON'));
      await admin.resume(budget.conversationId);
      const arabic=await chat.processWidgetMessage({...base,language:'ar',message:'مرحبا'});assert.match(arabic.reply,/[\u0600-\u06FF]/);
      const transcripts=await conversations.getTranscripts({tenantId:'uae_emaar',query:'Verification Buyer'});assert.ok(transcripts.some(c=>c.id===budget.conversationId));
      const flagged=await tx.message.findMany({where:{conversationId:budget.conversationId}});assert.ok(flagged.some(m=>m.metadata.qualityFlag==='FALLBACK'));
      throw rollback;
    },{timeout:120000,maxWait:10000});
  } catch(error) {if(error!==rollback)throw error;}
  console.log('PASS: greeting, AED qualification, visit request, takeover, human reply/history, resume, Arabic fallback, transcripts and quality flags. Verification data rolled back.');
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.$disconnect());
