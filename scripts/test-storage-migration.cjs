const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2019}}).outputText,f)
const Menus=require('../src/server/menus.ts').default,Tags=require('../src/server/tags.ts').default,Setting=require('../src/server/setting.ts').default,Theme=require('../src/server/theme.ts').default
async function main(){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gridea-lowdb7-'))
 try{
  fs.cpSync(path.resolve(__dirname,'../public/default-files'),tmp,{recursive:true})
  const theme=JSON.parse(fs.readFileSync(path.join(tmp,'config/theme.json')))
  theme.config.tagUrlFormat='SLUG';fs.writeFileSync(path.join(tmp,'config/theme.json'),JSON.stringify(theme))
  const posts=JSON.parse(fs.readFileSync(path.join(tmp,'config/posts.json')))
  const originalSetting=JSON.parse(fs.readFileSync(path.join(tmp,'config/setting.json')))
  posts.menus=[{name:'中文',link:'/a',openType:'Internal'},{name:'B',link:'/b',openType:'External'}]
  posts.posts=[{data:{tags:['中文','Existing']}}]; posts.tags=[{name:'Existing',slug:'keep-existing-link',used:true},{name:'Unused',slug:'old-unused',used:false}]
  fs.writeFileSync(path.join(tmp,'config/posts.json'),JSON.stringify(posts))
  const app={appDir:tmp,db:{themeConfig:theme.config,currentThemeConfig:[]}}
  const menus=new Menus(app);assert.equal(menus.list()[0].name,'中文')
  await menus.saveMenus([...menus.list()].reverse());assert.equal(new Menus(app).list()[0].name,'B')
  assert.deepEqual((await menus.deleteMenu('中文')).map(x=>x.name),['中文']);assert.equal(new Menus(app).list().length,1)
  await menus.saveMenu({name:'C',link:'/c',openType:'Internal'});assert.equal(new Menus(app).list().length,2)
  const tags=await new Tags(app).list();assert.equal(tags.find(t=>t.name==='Existing').slug,'keep-existing-link');assert.equal(tags.find(t=>t.name==='Unused').used,false)
  assert.equal(tags.find(t=>t.name==='中文').slug,'zhong-wen');assert.equal((await new Tags(app).deleteTag('Unused'))[0].slug,'old-unused')
  const settings=new Setting(app);assert.deepEqual(settings.getSetting(),originalSetting.config)
  await settings.saveSetting({...settings.getSetting(),siteName:'中文 😀',unknownField:{preserve:true}})
  assert.equal(new Setting(app).getSetting().unknownField.preserve,true)
  await settings.saveCommentSetting({enable:true});assert.equal(new Setting(app).getCommentSetting().enable,true)
  const themes=new Theme(app);await themes.saveThemeCustomConfig({links:[{name:'B'},{name:'A'}]})
  assert.equal((await new Theme(app).getThemeCustomConfig()).links[0].name,'B')
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp,'config',`theme.${theme.config.themeName}.config.json`))).links,[{name:'B'},{name:'A'}])
  for(const invalid of ['', '{broken']){const file=path.join(tmp,'config/setting.json');fs.writeFileSync(file,invalid);assert.throws(()=>new Setting(app));assert.equal(fs.readFileSync(file,'utf8'),invalid)}
  console.log('PASS lowdb 7: legacy JSON, Unicode/unknown fields, menu reorder/add/delete, tag URLs, settings/theme backup reload and corrupt-file preservation')
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
main().catch(error=>{console.error(error);process.exitCode=1})
