// Read-only database and HTTP smoke checks; no AI/provider calls or data cleanup.
require('reflect-metadata');
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const assert = require('node:assert/strict');
const { Module } = require('@nestjs/common');
const { ConfigModule } = require('@nestjs/config');
const { NestFactory } = require('@nestjs/core');
const { DatabaseModule } = require('../apps/api/dist/modules/database/database.module');
const { PrismaService } = require('../apps/api/dist/modules/database/prisma.service');
const { AuthModule } = require('../apps/api/dist/modules/auth/auth.module');
const { UaeModule } = require('../apps/api/dist/modules/uae/uae.module');
class VerificationModule {}
Module({imports:[ConfigModule.forRoot({isGlobal:true,ignoreEnvFile:true}), DatabaseModule, AuthModule, UaeModule]})(VerificationModule);
(async () => {
  let app;
  try {
    app = await NestFactory.create(VerificationModule, {logger:false});
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');
    const db = app.get(PrismaService);
    const slugs = ['emaar','damac','sobha','nakheel','azizi'];
    const tenants = await db.tenant.findMany({where:{slug:{in:slugs}}, include:{_count:{select:{projects:true,leads:true}}},orderBy:{slug:'asc'}});
    assert.equal(tenants.length,5);
    const ids = tenants.map(t=>t.id);
    const [projects, faqs, leads, conversations, visits, users] = await Promise.all([
      db.project.count({where:{id:{startsWith:'uae_'},tenantId:{in:ids},isSynthetic:true}}),
      db.knowledgeItem.count({where:{id:{startsWith:'uae_'},project:{tenantId:{in:ids}},isApproved:true}}),
      db.lead.count({where:{id:{startsWith:'uae_'},tenantId:{in:ids}}}),
      db.conversation.count({where:{id:{startsWith:'uae_'},lead:{tenantId:{in:ids}}}}),
      db.visit.count({where:{id:{startsWith:'uae_'},project:{tenantId:{in:ids}}}}),
      db.user.count({where:{tenantId:{in:ids},email:{endsWith:'.example.com'}}}),
    ]);
    assert.equal(projects,35);assert.equal(faqs,420);assert.equal(leads,35);assert.equal(conversations,35);assert.equal(visits,10);assert.equal(users,11);
    const base = `${await app.getUrl()}/api/v1`;
    async function call(path,options={}) { const res=await fetch(base+path,options);return {status:res.status,body:await res.json()}; }
    assert.equal((await call('/uae/leads')).status,401);
    const login = await call('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'admin@emaar.example.com',password:process.env.SEED_ADMIN_PASSWORD || 'UaePoc!2026'})});
    assert.ok(login.body.accessToken,'Seeded admin must be able to sign in');
    const headers={Authorization:`Bearer ${login.body.accessToken}`};
    const emaar = tenants.find(t=>t.slug==='emaar'), damac=tenants.find(t=>t.slug==='damac');
    const own = await call('/uae/leads',{headers});assert.equal(own.status,200);assert.ok(own.body.every(l=>l.tenantId===emaar.id));
    const other = await call(`/uae/leads?tenantId=${damac.id}`,{headers});assert.equal(other.status,403);
    const filtered = await call('/uae/leads?preference=OFF_PLAN',{headers});assert.equal(filtered.status,200);assert.ok(filtered.body.every(l=>l.qualificationProfile.propertyPreference==='OFF_PLAN'));
    for(const route of ['/uae/leaderboard','/uae/quality',`/uae/leads/uae_emaar_project_1_lead/timeline`]) {
      const result=await call(route,{headers});assert.equal(result.status,200,route);assert.ok(Array.isArray(result.body),route);
    }
    console.log(JSON.stringify({counts:{developers:tenants.length,projects,approvedFaqs:faqs,leads,conversations,visits,users},checks:['seed counts','admin login','JWT required','tenant isolation','off-plan filter','leaderboard','quality review query','lead timeline']},null,2));
  } finally { if(app) await app.close(); }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
