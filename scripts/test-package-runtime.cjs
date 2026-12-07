const fs = require('fs'), path = require('path'), os = require('os'), {spawnSync} = require('child_process')
const root = path.resolve(__dirname, '..')
if (!process.argv[2]) throw new Error('Pass the packaged .app path')
const build = path.resolve(process.argv[2], 'Contents/Resources/app/background.js')
const appMetadata = JSON.parse(fs.readFileSync(path.join(path.dirname(build), 'package.json'), 'utf8'))
const appVersion = appMetadata.version
const appDisplayVersion = `${appVersion.replace('-Beta.', ' Beta ')}（Build ${appMetadata.arm64Build}，Baseline ${appMetadata.upstreamBaseline}）`
const punctuationCases = require('./fixtures/markdown-cjk.cjs')
if (!fs.existsSync(build)) throw new Error('Complete pnpm build:arm64 before running the site-switch test')
const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'gridea-site-switch-')))
try {
 for (const name of ['A','B']) {
  const dir=path.join(temp,name)
  fs.cpSync(path.join(root,'public/default-files'),dir,{recursive:true})
  const file=path.join(dir,'config/theme.json'), json=JSON.parse(fs.readFileSync(file))
  json.config.siteName='Fixture '+name
  fs.writeFileSync(file,JSON.stringify(json))
 }
 if(process.env.GRIDEA_TEST_MONACO){
  for(const file of fs.readdirSync(path.join(temp,'A','posts')).filter(name=>name.endsWith('.md'))) fs.appendFileSync(path.join(temp,'A','posts',file),'\n\n$x^2$\n');
  for(const file of fs.readdirSync(path.join(temp,'B','posts')).filter(name=>name.endsWith('.md'))) fs.appendFileSync(path.join(temp,'B','posts',file),'\n\n$x^2$\n');
 }
 if(process.env.GRIDEA_TEST_DRAFT_RECOVERY){
  const posts=path.join(temp,'A','posts');
  for(const name of fs.readdirSync(posts).filter(name=>name.endsWith('.md'))){
   fs.appendFileSync(path.join(posts,name),'\nrecovery-marker-before\nrecovery-unchanged-context\n');
  }
 }
 fs.mkdirSync(path.join(temp,'.gridea'))
 fs.writeFileSync(path.join(temp,'.gridea/config.json'),JSON.stringify({sourceFolder:path.join(temp,'A')}))
 const harness=path.join(temp,'main.cjs')
 fs.writeFileSync(harness,`
const {app,BrowserWindow,dialog,Menu,shell,screen}=require('electron'), assert=require('assert/strict');
process.on('uncaughtException',error=>{console.error(error);app.exit(1)});
let target; dialog.showOpenDialog=async options=>{assert.equal(options.defaultPath,process.env.GRIDEA_TEST_HOME);return {canceled:false,filePaths:[target]}};
const watchdog=setTimeout(()=>{console.error('Runtime test exceeded 45 seconds');app.exit(1)},45000);
const childProcess=require('node:child_process');
const execFile=childProcess.execFile;
const previewSounds=[];
childProcess.execFile=(file,...args)=>{
 if(file!=='/usr/bin/afplay')return execFile(file,...args);
 previewSounds.push(...args[0]);
 args[2](null,'','');
};
const issues=[];
let auditReady;
app.once('browser-window-created',(_event,win)=>{
 // Keep automation timers deterministic when another app covers the test window.
 win.webContents.setBackgroundThrottling(false);
 const debug=win.webContents.debugger;
 debug.attach();
 debug.on('message',(_event,method,params)=>{
  if(method==='Audits.issueAdded') issues.push(params.issue);
 });
 auditReady=debug.sendCommand('Audits.enable');
});
let mockedLocale=process.env.GRIDEA_TEST_SYSTEM_LOCALE || 'fr-CA';
if(process.env.GRIDEA_TEST_LOCALIZATION) app.getLocale=()=>mockedLocale;
const fs=require('node:fs'), path=require('node:path');
const testHome=process.env.GRIDEA_TEST_HOME;
let aboutPanelOptions;
const setAboutPanelOptions=app.setAboutPanelOptions.bind(app);
app.setAboutPanelOptions=options=>{
 aboutPanelOptions=options;
 setAboutPanelOptions(options);
};
if(process.env.GRIDEA_TEST_CLEAN_INSTALL){
 app.setPath('appData',testHome);
 const profileCase = process.env.GRIDEA_TEST_CLEAN_INSTALL;
 if(profileCase === 'legacy' || profileCase === 'existing'){
  const previous = path.join(testHome,'Gridea ARM Preview','.gridea');
  fs.mkdirSync(previous,{recursive:true});
  fs.writeFileSync(path.join(previous,'config.json'),JSON.stringify({sourceFolder:path.join(testHome,'A')}));
  if(profileCase === 'existing'){
   const current = path.join(testHome,'Gridea','.gridea');
   fs.mkdirSync(current,{recursive:true});
   fs.writeFileSync(path.join(current,'config.json'),JSON.stringify({sourceFolder:path.join(testHome,'B')}));
  }
 }
 delete process.env.GRIDEA_TEST_HOME;
 require(path.join(path.dirname(process.env.GRIDEA_SWITCH_BUILD),'startup.cjs'));
}else{
 require(process.env.GRIDEA_SWITCH_BUILD);
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 try{
  const win=BrowserWindow.getAllWindows()[0];
  const bounds=win.getBounds(), area=screen.getDisplayMatching(bounds).workArea;
  assert.ok(Math.abs(bounds.x-(area.x+(area.width-bounds.width)/2))<=1);
  assert.ok(Math.abs(bounds.y-(area.y+(area.height-bounds.height)/2))<=1);
  console.log('PASS startup window is centered in the display work area');
  if(process.platform==='darwin'){
   assert.equal(aboutPanelOptions?.applicationVersion,${JSON.stringify(appDisplayVersion)});
   assert.equal(aboutPanelOptions.version,'');
   console.log('PASS native About uses the in-app version format');
  }
  await auditReady;
  assert.equal(win.webContents.getLastWebPreferences().sandbox,true);
  const run=s=>win.webContents.executeJavaScript('('+${JSON.stringify(require('./fixtures/vue3-test-tree.cjs').toString())}+')();'+s);
  const setAppearance = mode => run("(() => { const mode = "+JSON.stringify(mode)+"; localStorage.setItem('appearance',mode); window.gridea.send('app-appearance',mode); document.documentElement.dataset.theme=mode; document.documentElement.style.colorScheme=mode; window.dispatchEvent(new Event('gridea-appearance-changed')); return document.querySelector('#app').__vue__.$nextTick().then(()=>true) })()");
  const wait=async fn=>{for(let i=0;i<150;i++){try{if(await fn())return}catch{} await delay(100)}throw Error('Timed out waiting for site')};
  if(process.env.GRIDEA_TEST_CLEAN_INSTALL){
   const profileCase = process.env.GRIDEA_TEST_CLEAN_INSTALL;
   const home=path.join(testHome,'Gridea');
   const blog=profileCase === 'legacy' ? path.join(testHome,'A') :
     profileCase === 'existing' ? path.join(testHome,'B') : path.join(home,'Gridea');
   assert.equal(app.getPath('userData'),home);
   await wait(()=>run("document.querySelector('#app')?.__vue__?.$site.appDir === "+JSON.stringify(blog)));
   assert.deepEqual(fs.readdirSync(path.join(blog,'themes')).sort(),['fly','notes','paper','simple']);
   assert.equal(JSON.parse(fs.readFileSync(path.join(home,'.gridea','config.json'))).sourceFolder,blog);
   assert.ok(!issues.some(issue=>/SharedArrayBuffer/i.test(JSON.stringify(issue))),JSON.stringify(issues));
   console.log('PASS Gridea Application Support profile:',profileCase);
   clearTimeout(watchdog);app.quit();return;
  }
  await wait(()=>run("document.querySelector('#app')?.__vue__?.$site.appDir === "+JSON.stringify(process.env.GRIDEA_TEST_HOME+'/A')));
  if(process.env.GRIDEA_TEST_UPDATE){
   let payload=[],responseCode=200,requests=0;
   const debug=win.webContents.debugger;
   debug.on('message',(_event,method,params)=>{
    if(method==='Fetch.requestPaused'){
     requests++;
     debug.sendCommand('Fetch.fulfillRequest',{requestId:params.requestId,responseCode,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'}],body:Buffer.from(JSON.stringify(payload)).toString('base64')}).catch(console.error);
    }
   });
   await debug.sendCommand('Fetch.enable',{patterns:[{urlPattern:'https://api.github.com/repos/Gridea-Community/gridea-arm64/releases*'}]});
   await run("document.querySelector('.ri-equalizer-line').click()");
   const clickCheck=()=>run("Array.from(document.querySelectorAll('button')).find(el=>el.textContent.trim()===document.querySelector('#app').__vue__.$t('checkUpdates')).click()");
   const status=()=>run("Array.from(document.querySelectorAll('[role=status]')).map(el=>el.textContent).join(' ')");
   const translated=key=>run("document.querySelector('#app').__vue__.$t("+JSON.stringify(key)+")");
   await wait(()=>run("Array.from(document.querySelectorAll('button')).some(el=>el.textContent.trim()===document.querySelector('#app').__vue__.$t('checkUpdates'))"));
   await clickCheck();
   await wait(async()=>String(await status()).includes(await translated('noUpdateAvailable')));
   console.log('PASS update check no-update feedback');
   const [major, minor, patch] = ${JSON.stringify(appVersion)}.split('-')[0].split('.');
   const nextVersion = [major, minor, patch, 1, 2].join('.');
   const nextTag = 'v' + nextVersion;
   payload=[{tag_name:nextTag,prerelease:false,body:'- Fixture update <script>unsafe</script>',assets:[{name:'Gridea-for-ARM64_'+nextVersion+'.zip'}]}];
   await clickCheck();
   await wait(()=>run("Array.from(document.querySelectorAll('.ant-modal h3')).some(el=>el.textContent==="+JSON.stringify(nextTag)+")"));
   assert.equal(await run("Boolean(document.querySelector('.release-notes script'))"),false);
   const opened=[];shell.openExternal=async url=>{opened.push(url)};
   await run("document.querySelector('.release-notes').parentElement.querySelector('button').click()");
   await wait(()=>opened.length===1);
   assert.equal(opened[0],'https://github.com/Gridea-Community/gridea-arm64/releases/tag/'+nextTag);
   await run("document.querySelector('.release-notes').closest('.ant-modal').querySelector('.ant-modal-close').click()");
   console.log('PASS five-part release update dialog, safe release text and project release destination');
   responseCode=403;payload={message:'Forbidden'};
   await clickCheck();await wait(async()=>String(await status()).includes(await translated('updateCheckFailed')));
   responseCode=403;payload={message:'API rate limit exceeded'};
   await clickCheck();await wait(async()=>String(await status()).includes(await translated('updateCheckLimited')));
   responseCode=429;payload={message:'rate limited'};
   await clickCheck();await wait(async()=>String(await status()).includes(await translated('updateCheckLimited')));
   responseCode=500;payload={message:'failure'};
   await clickCheck();await wait(async()=>String(await status()).includes(await translated('updateCheckFailed')));
   assert.equal(requests,6);
   console.log('PASS update rate limit and network failure feedback; retry remains available');
   clearTimeout(watchdog);app.quit();return;
  }
  if(process.env.GRIDEA_DRAFT_TEST_PHASE){
   const phase=process.env.GRIDEA_DRAFT_TEST_PHASE;
   const fixture=path.join(testHome,'A');
   const directory=path.join(testHome,'draft-recovery');
   const view="function find(vm,key){if(typeof vm[key]==='function')return vm;for(const child of vm.$children){const match=find(child,key);if(match)return match}}const root=document.querySelector('#app').__vue__;";
   const action=code=>run("(()=>{"+view+code+"})()");
   const open=async mode=>{
    await action("const articles=find(root,'newArticle');"+(mode==='new'?"articles.newArticle()":"articles.editPost(articles.site.posts[0])")+";return true");
    await wait(()=>action("return Boolean(find(root,'restoreDraft'))"));
   };
   const files=()=>fs.existsSync(directory)?fs.readdirSync(directory).filter(name=>name.endsWith('.json')):[];
   const names=fs.readdirSync(path.join(fixture,'posts')).filter(name=>name.endsWith('.md'));
   const original=JSON.stringify(names.map(name=>[name,fs.readFileSync(path.join(fixture,'posts',name),'utf8')]));
   const baselineFile=path.join(testHome,'original-posts.json');
   const update=mode=>action("const editor=find(root,'restoreDraft');Object.assign(editor.form,{title:'Recovery "+mode+"',content:"+(mode==='existing'?"editor.form.content.replace('recovery-marker-before','**Unsaved existing**')":"'**Unsaved new**'")+",fileName:'recovery-"+mode+"',tags:['recovery'],hideInList:true,isTop:true,featureImagePath:'https://example.test/cover.png'});editor.form.date=editor.form.date.clone().year(2022);editor.featureType='EXTERNAL';editor.fileNameChanged=true;return true");
   if(phase==='write'){
    fs.writeFileSync(baselineFile,original);
    await open('new');
    await update('new');
    await wait(()=>files().length===1);
    await action("find(root,'newArticle').close();return true");
    await wait(()=>action("return !find(root,'restoreDraft')"));
    await open('existing');
    await update('existing');
    await wait(()=>files().length===2);
    console.log('PASS both recovery snapshots flushed before forced app exit');
    process.kill(process.pid,'SIGKILL');
    return;
   }
   assert.equal(original,fs.readFileSync(baselineFile,'utf8'));
   for(const mode of ['new','existing']){
    await open(mode);
    assert.equal(await action("return find(root,'restoreDraft').recoveryDraft.title"),'Recovery '+mode);
    const comparison=await run("document.querySelector('.draft-recovery-diff').textContent");
    assert.ok(comparison.includes('**Unsaved '+mode+'**'));
    if(mode==='existing'){
     assert.ok(comparison.includes('recovery-marker-before'));
     assert.ok(!comparison.includes('recovery-unchanged-context'));
    }
    await action("find(root,'restoreDraft').restoreDraft();return true");
    const restored=await action("return find(root,'restoreDraft').draftSnapshot");
    assert.equal(restored.title,'Recovery '+mode);
    assert.ok(restored.content.includes('**Unsaved '+mode+'**'));
    if(mode==='existing')assert.ok(restored.content.includes('recovery-unchanged-context'));
    assert.equal(restored.fileName,'recovery-'+mode);
    assert.deepEqual(restored.tags,['recovery']);
    assert.match(restored.date,/^2022-/);
    assert.equal(restored.hideInList,true);
    assert.equal(restored.isTop,true);
    assert.equal(restored.featureType,'EXTERNAL');
    assert.equal(restored.featureImagePath,'https://example.test/cover.png');
    assert.equal(JSON.stringify(names.map(name=>[name,fs.readFileSync(path.join(fixture,'posts',name),'utf8')])),original);
    if(mode==='new'){
     await action("find(root,'newArticle').close();return true");
     await wait(()=>action("return !find(root,'restoreDraft')"));
     await open('new');
     await action("find(root,'restoreDraft').discardRecoveryDraft();find(root,'newArticle').close();return true");
     await wait(()=>action("return !find(root,'restoreDraft')"));
     assert.equal(files().length,1);
    }else{
     await action("find(root,'restoreDraft').normalSavePost();return true");
     await wait(()=>files().length===0);
     assert.match(fs.readFileSync(path.join(fixture,'posts','recovery-existing.md'),'utf8'),/Unsaved existing/);
    }
   }
   console.log('PASS new and existing article recovery after a full app kill, with changed-only comparison, discard and save cleanup');
   clearTimeout(watchdog);app.quit();return;
  }
  if(process.env.GRIDEA_EXPECTED_DISPLAY_VERSION){
   await run("document.querySelector('.ri-equalizer-line').click()");
   await wait(()=>run("document.body.textContent.includes("+JSON.stringify(process.env.GRIDEA_EXPECTED_DISPLAY_VERSION)+")"));
   console.log('PASS settings display version',process.env.GRIDEA_EXPECTED_DISPLAY_VERSION);
  }
  if(process.env.GRIDEA_TEST_LOCALIZATION){
   const languages=[
    ['zhHans','zh-CN','外观','跟随系统','编辑','帮助','了解更多','Gridea 帮助'],
    ['zh_HK','zh-HK','外觀','跟從系統設定','編輯','說明','了解更多','Gridea 說明'],
    ['zh_TW','zh-TW','外觀','跟隨系統','編輯','輔助說明','瞭解更多','Gridea 說明'],
    ['en','en','Appearance','Follow System','Edit','Help','Learn More','Gridea Help'],
    ['fr_FR','fr-FR','Apparence','Suivre le système','Éditer','Aide','En savoir plus','Aide de Gridea'],
    ['ja_JP','ja-JP','外観','システム設定に従う','編集','ヘルプ','詳しく見る','Gridea ヘルプ'],
    ['ru','ru','Оформление','Как в системе','Редактировать','Помощь','Подробнее','Справка Gridea'],
   ];
   const readLanguage=()=>run("document.querySelector('#app').__vue__.$i18n.locale");
   const verify=async ([key,lang,appearance,system,edit,help,learn,upstream])=>{
    assert.equal(await readLanguage(),key);
    assert.equal(await run("document.documentElement.lang"),lang);
    await wait(()=>run("Array.from(document.querySelectorAll('[aria-label]')).some(el=>el.getAttribute('aria-label')==="+JSON.stringify(appearance)+" && el.textContent.includes("+JSON.stringify(system)+"))"));
    await wait(async()=>Menu.getApplicationMenu().items.some(item=>item.label===help));
    const menu=Menu.getApplicationMenu().items;
    assert.ok(menu.some(item=>item.label===edit));
    if(key==='zh_HK' || key==='zh_TW'){
     const commands=menu.find(item=>item.label===edit).submenu.items;
     assert.equal(commands.find(item=>item.role==='cut').label,'剪下');
     assert.equal(commands.find(item=>item.role==='paste').label,'貼上');
     assert.equal(commands.find(item=>item.role==='copy').label,key==='zh_HK'?'複製':'拷貝');
     const terms=await run("['email','articleDefault','tagDefault','numberArticlesRSS','inConfig'].map(key=>document.querySelector('#app').__vue__.$t(key))");
     assert.deepEqual(terms,[key==='zh_HK'?'電郵':'電子郵件','文章 URL 預設格式','標籤 URL 預設格式','RSS/Feed 文章數量','設定中']);
    }
    assert.deepEqual(menu.find(item=>item.label===help).submenu.items.map(item=>item.label),[learn,upstream]);
   };
   const systemLocale=process.env.GRIDEA_TEST_SYSTEM_LOCALE || 'fr-CA';
   const initialLanguage=systemLocale==='zh-Hant-HK' ? 'zh_HK' : systemLocale==='zh-Hant-TW' ? 'zh_TW' : 'fr_FR';
   assert.equal(await readLanguage(),initialLanguage);
   await run("document.querySelector('.ri-equalizer-line').click()");
   await verify(languages.find(item=>item[0]===initialLanguage));
   assert.equal(await run("document.querySelector('input[name=currentLanguage]:checked').value"),'system');
   console.log('PASS first launch follows',systemLocale,'in settings and menu');
   for(const language of languages){
    const key=language[0];
    await run("(()=>{const radio=Array.from(document.querySelectorAll('input[name=currentLanguage]')).find(el=>el.value==="+JSON.stringify(key)+");radio.click();return new Promise(r=>setTimeout(()=>{radio.closest('form').querySelector('button').click();r(true)},0))})()");
    await verify(language);
    console.log('PASS localization',key);
   }
   mockedLocale='ja-JP';
   await run("window.dispatchEvent(new Event('focus'))");
   assert.equal(await readLanguage(),'ru');
   const pickLanguage=key=>run("(()=>{const radio=Array.from(document.querySelectorAll('input[name=currentLanguage]')).find(el=>el.value==="+JSON.stringify(key)+");radio.click();return new Promise(r=>setTimeout(()=>{radio.closest('form').querySelector('button').click();r(true)},0))})()");
   await pickLanguage('system');
   await verify(languages.find(item=>item[0]==='ja_JP'));
   mockedLocale='en-GB';
   await run("window.dispatchEvent(new Event('focus'))");
   await verify(languages.find(item=>item[0]==='en'));
   await pickLanguage('ru');
   console.log('PASS manual language stays fixed and system mode follows locale changes');
   const loaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));
   await run("window.gridea.send('app-refresh')");
   await loaded;
   await wait(()=>run("!!document.querySelector('.ri-equalizer-line')"));
   await run("document.querySelector('.ri-equalizer-line').click()");
   await verify(languages[languages.length-1]);
   console.log('PASS selected language and native menu survive reload');
   const opened=[];
   shell.openExternal=async url=>{opened.push(url)};
   const help=Menu.getApplicationMenu().items.find(item=>item.label===languages[languages.length-1][5]);
   for(const item of help.submenu.items) item.click();
   assert.deepEqual(opened,['https://github.com/Gridea-Community/gridea-arm64','https://github.com/getgridea/gridea']);
   console.log('PASS both Help menu destinations');
  }
  for(const [route,name] of [['/theme','B'],['/setting','A'],['/theme','B']]){
   await run("document.querySelector('#app').__vue__.$router.push("+JSON.stringify(route)+").then(()=>true,()=>true)");
   target=process.env.GRIDEA_TEST_HOME+'/'+name;
   assert.equal(await run("window.gridea.invoke('app-select-folder').then(()=>new Promise(resolve=>{window.gridea.receive('app-source-folder-set',resolve,true);window.gridea.send('app-source-folder-setting',"+JSON.stringify(target)+")}))"),true);
   const loaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));
   await run("window.gridea.send('app-refresh')");
   await loaded;
   await wait(()=>run("document.querySelector('#app')?.__vue__?.$site.appDir === "+JSON.stringify(target)));
   const state=await run("(()=>{const vm=document.querySelector('#app').__vue__;return {route:vm.$route.path,name:vm.$site.themeConfig.siteName,posts:vm.$site.posts.length,themes:vm.$site.themes.length}})()");
   assert.equal(state.route,route);assert.equal(state.name,'Fixture '+name);assert.ok(state.posts>0);assert.equal(state.themes,4);
   assert.equal(BrowserWindow.getAllWindows().length,1);
   console.log('PASS site switch',route,name);
  }

  for(const theme of ['fly','notes','paper','simple']){
    const result=await run("(async()=>{const site=document.querySelector('#app').__vue__.$site; const config={...site.themeConfig,themeName:"+JSON.stringify(theme)+"};const saved=await new Promise(r=>{window.gridea.receive('theme-saved',r,true);window.gridea.send('theme-save',config)}); if(!saved)throw Error('Theme save failed');await new Promise(r=>{window.gridea.receive('app-site-loaded',r,true);window.gridea.send('app-site-reload',{})});return await new Promise(r=>{window.gridea.receive('html-rendered',r,true);window.gridea.send('html-render')})})()");
    assert.equal(result.success,true,result.message);assert.ok(Number.isInteger(result.port));console.log('PASS packaged theme generation',theme);
    const response=await fetch('http://localhost:'+result.port+'/');
    assert.equal(response.status,200);
    const siteName=JSON.parse(fs.readFileSync(path.join(target,'config/theme.json'),'utf8')).config.siteName;
    assert.ok((await response.text()).includes(siteName));
    const atom=await fetch('http://localhost:'+result.port+'/atom.xml');assert.equal(atom.status,200);
    const atomXML=await atom.text();assert.ok(atomXML.includes('http://www.w3.org/2005/Atom'));assert.ok(atomXML.includes(siteName));
    console.log('PASS packaged HTTP preview and Atom feed',theme);
    if(process.env.GRIDEA_TEST_MONACO){
      const mathAssets=path.join(process.env.GRIDEA_TEST_HOME,'.gridea/output/assets/gridea-katex');
      assert.ok(fs.readFileSync(path.join(mathAssets,'katex.min.css'),'utf8').includes('KaTeX'));
      assert.ok(fs.readdirSync(path.join(mathAssets,'fonts')).some(file=>file.endsWith('.woff2')));
      console.log('PASS packaged matching KaTeX CSS and local fonts',theme);
    }
  }
  assert.deepEqual(previewSounds,[]);
  await run("document.querySelector('.ri-equalizer-line').click()");
  await wait(()=>run("Boolean(document.querySelector('.preview-sound-setting button'))"));
  assert.equal(await run("(()=>{function find(vm){if(typeof vm.checkUpdate==='function')return vm;for(const child of vm.$children){const found=find(child);if(found)return found}}return find(document.querySelector('#app').__vue__).version})()"),${JSON.stringify(appDisplayVersion)});
  assert.ok(await run("document.body.textContent.includes("+${JSON.stringify(JSON.stringify(appDisplayVersion))}+")"));
  console.log('PASS packaged in-app version display',${JSON.stringify(appDisplayVersion)});
  assert.equal(await run("document.querySelector('.preview-sound-setting button').classList.contains('ant-switch-checked')"),false);
  await run("document.querySelector('.preview-sound-setting button').click()");
  await wait(()=>run("localStorage.getItem('previewSound')==='true'"));
  const soundReload=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));
  await run("window.gridea.send('app-refresh')");
  await soundReload;
  await wait(()=>run("Boolean(document.querySelector('.preview-btn'))"));
  console.log('PASS preview sounds default off and saved preference survives reload');
  previewSounds.length=0;
  const previewURLs=[];
  shell.openExternal=async url=>{previewURLs.push(url)};
  const checkChinesePreview=process.env.GRIDEA_TEST_PREVIEW_ZH==='1';
  if(checkChinesePreview)await run("document.querySelector('#app').__vue__.$i18n.locale='zhHans'");
  const undefinedDiagnostic=checkChinesePreview?'未定义':'не определена.';
  const themePath=path.join(target,'themes','simple');
  const styles=path.join(themePath,'assets','styles','main.less');
  const customPage=path.join(themePath,'templates','broken-preview.ejs');
  for(const [file,contents,diagnostic] of [
   [styles,'.broken { color: ;', 'Unrecognised input'],
   [customPage,'<% throw new Error("broken-preview-fixture") %>','broken-preview-fixture'],
   ...(process.env.GRIDEA_TEST_LOCALIZATION ? [[customPage,'<%= post.feature %> '+ 'long line '.repeat(200),undefinedDiagnostic]] : []),
  ]){
   const previous=fs.existsSync(file)?fs.readFileSync(file):null;
   try{
    fs.writeFileSync(file,contents);
    win.blur();
    assert.equal(win.isFocused(),false);
    await run("document.querySelector('.preview-btn').click()");
    await wait(()=>run("Array.from(document.querySelectorAll('.ant-modal .preview-error-reason')).some(el=>el.textContent.includes("+JSON.stringify(diagnostic)+"))"));
    assert.equal(win.isFocused(),false);
    assert.equal(previewURLs.length,0);
    const detail=await run("Array.from(document.querySelectorAll('.ant-modal .preview-error-reason')).find(el=>el.textContent.includes("+JSON.stringify(diagnostic)+")).textContent");
    const modalSelector="Array.from(document.querySelectorAll('.ant-modal')).find(el=>el.querySelector('.preview-error-reason')?.textContent.includes("+JSON.stringify(diagnostic)+"))";
    assert.ok((await run(modalSelector+".querySelector('.preview-error-location').textContent")).includes(file));
    assert.equal(await run("Boolean("+modalSelector+".querySelector('details'))"),false);
    if(diagnostic===undefinedDiagnostic){
     assert.ok(await run(modalSelector+".querySelector('pre').textContent.includes('post.feature')"));
     const scroll=await run("(()=>{const modal="+modalSelector+"; const code=modal.querySelector('pre'); const reason=modal.querySelector('.preview-error-reason'); const before=reason.getBoundingClientRect().left; code.scrollLeft=code.scrollWidth; return {offset:code.scrollLeft,stationary:reason.getBoundingClientRect().left===before,inside:code.contains(reason)}})()");
     assert.ok(scroll.offset>0);
     assert.equal(scroll.stationary,true);
     assert.equal(scroll.inside,false);
     const name=String.fromCharCode(96)+'post'+String.fromCharCode(96);
     assert.equal(detail.trim().split(String.fromCharCode(10)).pop(),checkChinesePreview?'变量 '+name+' 未定义':'Переменная '+name+' не определена.');
    }

    if(checkChinesePreview){
     assert.equal(await run(modalSelector+".querySelector('h2 + p').textContent"),'请根据错误详情检查主题模板或样式，修正后再试');
    }
    assert.ok(await run("parseFloat(getComputedStyle("+modalSelector+".querySelector('.preview-error-details')).marginTop)>0"));
    assert.ok(await run("parseFloat(getComputedStyle("+modalSelector+".querySelector('.preview-error-location')).marginBottom)>0"));
    await run("Array.from(document.querySelectorAll('.ant-modal')).find(el=>el.querySelector('.preview-error-reason')?.textContent.includes("+JSON.stringify(diagnostic)+")).querySelector('.ant-modal-close').click()");
    console.log('PASS preview error shown without refocusing:',diagnostic);
   }finally{
    if(previous===null)fs.unlinkSync(file);
    else fs.writeFileSync(file,previous);
   }
  }
  await run("document.querySelector('.preview-btn').click()");
  await wait(()=>previewURLs.length===1);
  assert.match(previewURLs[0],/^http:\\/\\/localhost:[0-9]+$/);
  console.log('PASS preview succeeds after fixing the broken theme');
  if(process.env.GRIDEA_TEST_MIGRATION_PAGES){
   for(const mode of ['light','dark']){
    await setAppearance(mode);
    assert.equal(await run("getComputedStyle(document.querySelector('.ant-message-notice-content')).borderTopLeftRadius"),'16px');
    const toast=await run("(()=>{ const message=document.querySelector('.ant-message-success'); const icon=message.querySelector('.anticon').getBoundingClientRect(), label=message.lastElementChild.getBoundingClientRect(); return { offset: icon.top+icon.height/2-label.top-label.height/2, display: getComputedStyle(message).display, alignment: getComputedStyle(message).alignItems, children:message.children.length } })()");
    assert.ok(Math.abs(toast.offset)<0.5,JSON.stringify(toast));
    assert.equal(await run("getComputedStyle(document.querySelector('.sider .ant-menu-inline')).borderInlineEndWidth"),'0px');
    await run("document.querySelector('.ri-equalizer-line').click()");
    await wait(()=>run("Boolean(document.querySelector('.system-settings-drawer.ant-drawer-open .ant-drawer-close'))"));
    await delay(350);
    const drawer=await run(\`(() => {
     const root = document.querySelector('.system-settings-drawer');
     const header = root.querySelector('.ant-drawer-header');
     const close = root.querySelector('.ant-drawer-close');
     const icon = close.querySelector('.ant-drawer-close-x');
     const h = header.getBoundingClientRect(), b = close.getBoundingClientRect();
     return { border: getComputedStyle(header).borderBottomWidth,
      right: h.right - b.right, top: b.top - h.top, height: b.height,
      headerHeight: h.height, iconWidth: icon.getBoundingClientRect().width };
    })()\`);
    assert.equal(drawer.border,'0px');
    const readSelected=()=>run(\`(() => {
     const drawer=document.querySelector('.system-settings-drawer');
     const segment=getComputedStyle(drawer.querySelector('.ant-radio-button-wrapper-checked'));
     const dot=getComputedStyle(drawer.querySelector('.ant-radio-checked .ant-radio-inner'),'::after');
     return { segment:segment.backgroundColor, border:segment.borderColor, dot:dot.backgroundColor, width:dot.width, scale:dot.transform };
    })()\`);
    const accent=mode==='dark'?'rgb(232, 204, 105)':'rgb(27, 27, 24)';
    const expected={segment:mode==='dark'?accent:'rgb(255, 255, 255)',border:accent,dot:accent,width:'14px',scale:'matrix(0.875, 0, 0, 0.875, 0, 0)'};
    // The theme tokens settle after the drawer is already open.
    await wait(async()=>JSON.stringify(await readSelected())===JSON.stringify(expected));
    for(const [property, expected] of Object.entries({right:0,top:0,height:56,headerHeight:56,iconWidth:32})){
     assert.ok(Math.abs(drawer[property]-expected)<0.25,JSON.stringify(drawer));
    }
    if(process.env.GRIDEA_UI_SCREENSHOTS){
     fs.mkdirSync(process.env.GRIDEA_UI_SCREENSHOTS,{recursive:true});
     fs.writeFileSync(path.join(process.env.GRIDEA_UI_SCREENSHOTS,'system-settings-'+mode+'.png'),(await win.webContents.capturePage()).toPNG());
    }
    await run("document.querySelector('.system-settings-drawer .ant-drawer-close').click()");
    await wait(()=>run("!document.querySelector('.system-settings-drawer.ant-drawer-open')"));
    console.log('PASS original toast, sidebar and system drawer layout',mode);
   }
   await setAppearance('light');
  }
  if(process.platform==='darwin'){
   assert.deepEqual(previewSounds,[...Array(process.env.GRIDEA_TEST_LOCALIZATION ? 3 : 2).fill('/System/Library/Sounds/Basso.aiff'),'/System/Library/Sounds/Glass.aiff']);
   console.log('PASS distinct macOS sounds for preview failure and success');
  }
  if(process.env.GRIDEA_TEST_MONACO) await run("window.__grideaWorkerCheck={started:[],ready:[],errors:[]};window.Worker=class extends Worker{constructor(...args){super(...args);window.__grideaWorkerCheck.started.push(args[1]?.name||String(args[0]));this.addEventListener('message',event=>{if(event.data?.type==='vscode-worker-ready')window.__grideaWorkerCheck.ready.push(args[1]?.name)});this.addEventListener('error',event=>window.__grideaWorkerCheck.errors.push(event.message||'Worker failed'))}};true");
  await run("document.querySelector('#app').__vue__.$router.push('/articles').then(()=>true,()=>true)");
  assert.equal(await run("document.querySelector('.articles-page .post-title').getAttribute('role')"),'button');
  await run("Array.from(document.querySelectorAll('.articles-page [role=button]')).find(el=>el.getAttribute('aria-label')===document.querySelector('#app').__vue__.$t('newArticle')).click()");
  await wait(()=>run("!!document.querySelector('.monaco-editor [role=textbox][aria-label]')"));
  assert.equal(await run("document.querySelector('.article-update-page .save-btn').getAttribute('aria-disabled')"),'true');
  assert.ok(await run("document.querySelector('.article-update-page .save-btn').getAttribute('aria-label')"));
  assert.ok(await run("document.querySelector('.monaco-editor [role=textbox][aria-label]').getAttribute('aria-label').includes(document.querySelector('#app').__vue__.$t('draftRecoveryBody'))"));
  assert.equal(await run("document.querySelector('[role=status][aria-live=polite]').textContent"),await run("document.querySelector('#app').__vue__.$t('renderSuccess')"));
  console.log('PASS named article/editor controls, unavailable save state and preview live announcement');
  if(process.env.GRIDEA_TEST_EDITOR_TOOLS){
   const click=async (selector, hoverOnly=false)=>{
    const point=await run("(()=>{const el=document.querySelector("+JSON.stringify(selector)+");if(!el)return null;const r=el.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return {x,y,hit:el.contains(document.elementFromPoint(x,y)),target:document.elementFromPoint(x,y)?.className}})()");
    assert.ok(point?.hit,selector+' '+JSON.stringify(point));
    const {x,y}=point;
    const debug=win.webContents.debugger;
    await debug.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    if(hoverOnly) return;
    await debug.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await debug.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
   };
   for(const mode of ['light','dark']){
    await setAppearance(mode);
    for(const [icon,panel] of [['.zwicon-info-circle','.post-stats'],['.zwicon-smile','.emoji-card']]){
     await click('.right-tool-container '+icon);
     await wait(()=>run("Boolean(document.querySelector('.ant-popover:not(.ant-popover-hidden) "+panel+"'))"));
     assert.equal(await run("Boolean(document.querySelector('.ant-popover:not(.ant-popover-hidden) "+panel+"').closest('.ant-popover').querySelector('.ant-popover-arrow'))"),false);
    }
    await click('.right-tool-container .zwicon-cog');
    await wait(()=>run("Boolean(document.querySelector('.article-settings-drawer.ant-drawer-open .post-settings-form'))"));
    await delay(350);
    const dateGroup = '.article-settings-drawer .post-setting-group:nth-child(3)';
    if(!await run("document.querySelector("+JSON.stringify(dateGroup)+").open")) await click(dateGroup+' summary');
    const dateInput = dateGroup+' .ant-picker input';
    const dateValue = () => run("document.querySelector("+JSON.stringify(dateInput)+").value");
    const originalDate = await dateValue();
    const popup = '.article-date-popup:not(.ant-picker-dropdown-hidden)';
    const day = popup+' .ant-picker-cell-in-view:not(.ant-picker-cell-selected) .ant-picker-cell-inner';
    const confirmDate = popup+' .ant-picker-ok button';
    const assertDatePalette = async () => {
     const colors = await run("(() => {const popup=document.querySelector('.article-date-popup:not(.ant-picker-dropdown-hidden)');" +
      "const day=popup.querySelector('.ant-picker-cell-in-view.ant-picker-cell-selected .ant-picker-cell-inner');" +
      "const times=popup.querySelectorAll('.ant-picker-time-panel-cell-selected .ant-picker-time-panel-cell-inner');" +
      "return [day,...times].map(cell=>{const style=getComputedStyle(cell);return [style.backgroundColor,style.color]})})()");
     const expected = mode==='dark' ? ['rgb(232, 204, 105)','rgb(36, 33, 24)'] : ['rgb(27, 27, 24)','rgb(255, 255, 255)'];
     assert.deepEqual(colors,[expected,expected,expected,expected],'Selected date, hour, minute and second colors in '+mode);
    };
    await click(dateInput);
    await wait(()=>run("Boolean(document.querySelector("+JSON.stringify(day)+")?.getBoundingClientRect().width)"));
    await delay(350);
    await click(day,true);
    await delay(100);
    assert.equal(await dateValue(),originalDate,'Date input should stay unchanged on hover');
    await click(day);
    assert.notEqual(await dateValue(),originalDate,'Clicking a day should update the displayed date');
    await assertDatePalette();
    await click(dateGroup+' summary');
    assert.equal(await dateValue(),originalDate,'Dismissal should discard the unconfirmed date');
    await click(dateGroup+' summary');
    await click(dateInput);
    await delay(350);
    await click(day);
    const hourColumn = popup+' .ant-picker-time-panel-column:first-child';
    const nextHour = (Number(originalDate.slice(11,13))+1)%24;
    const hour = hourColumn+' .ant-picker-time-panel-cell:nth-child('+(nextHour+1)+') .ant-picker-time-panel-cell-inner';
    await run("document.querySelector("+JSON.stringify(hour)+").scrollIntoView({block:'nearest'})");
    await delay(350);
    await click(hour);
    const selection = await dateValue();
    assert.equal(Number(selection.slice(11,13)),nextHour,'Clicking the hour should update the displayed time');
    await assertDatePalette();
    if(process.env.GRIDEA_UI_SCREENSHOTS){
     fs.mkdirSync(process.env.GRIDEA_UI_SCREENSHOTS,{recursive:true});
     fs.writeFileSync(path.join(process.env.GRIDEA_UI_SCREENSHOTS,'date-picker-'+mode+'.png'),(await win.webContents.capturePage()).toPNG());
    }
    await click(confirmDate);
    assert.equal(await dateValue(),selection,'Confirming should retain the selected date and time');
    await click(dateInput);
    await delay(350);
    await click(popup+' .ant-picker-now-btn');
    assert.ok(Math.abs(Date.now()-new Date((await dateValue()).replace(' ','T')).getTime())<5000,'Now should apply the current date and time');
    if(await run("document.querySelector("+JSON.stringify(dateGroup)+").open")) await click(dateGroup+' summary');
    for(const group of [5,6]){
     const section='.article-settings-drawer .post-setting-group:nth-child('+group+')';
     if(!await run("document.querySelector("+JSON.stringify(section)+").open")) await click(section+' summary');
     const control=section+' [role=switch]';
     for(const checked of [false,true]){
      const aligned=await run("(()=>{ const el=document.querySelector("+JSON.stringify(control)+"); const r=el.getBoundingClientRect(), h=el.querySelector('.ant-switch-handle').getBoundingClientRect(); const on="+checked+"; return el.getAttribute('aria-checked')===String(on) && Math.abs(h.top-r.top-2)<0.5 && Math.abs(r.bottom-h.bottom-2)<0.5 && Math.abs((on?r.right-h.right:h.left-r.left)-2)<0.5 })()");
      assert.ok(aligned,'Switch alignment '+mode+' '+group+' '+checked);
      await click(control);
      await delay(300);
     }
     await click(section+' summary');
    }
    await click('.article-settings-drawer .ant-drawer-close');
    await wait(()=>run("!document.querySelector('.article-settings-drawer.ant-drawer-open')"));
    await delay(350);
    await click('.right-tool-container .zwicon-eye');
    await wait(()=>run("Boolean(document.querySelector('.article-preview-drawer.ant-drawer-open .preview-container'))"));
    await delay(350);
    await click('.article-preview-drawer .ant-drawer-close');
    await wait(()=>run("!document.querySelector('.article-preview-drawer.ant-drawer-open')"));
    await delay(350);
    console.log('PASS arrow-free popovers, clickable article settings, date and preview',mode);
   }
  }
  if(process.env.GRIDEA_TEST_MIGRATION_PAGES){
   await wait(()=>run("!document.querySelector('.article-update-page.is-entering') && !document.querySelector('.ant-message-notice')"));
   for(const mode of ['light','dark']){
    await setAppearance(mode);
    const state=await run(\`(() => {
     const header = document.querySelector('.article-update-page .page-title');
     const buttons = [...header.querySelectorAll('[role=button]')].map(button => {
      const {left, top, right} = button.getBoundingClientRect();
      return {left, top, right};
     });
     const {height, right} = header.getBoundingClientRect();
     return {height, right, buttons, background: getComputedStyle(header).backgroundColor};
    })()\`);
    assert.equal(state.buttons.length,3);
    assert.equal(state.background,mode==='light'?'rgb(255, 255, 255)':'rgb(27, 27, 30)');
    assert.ok(Math.abs(state.height-47)<=1, JSON.stringify(state));
    assert.deepEqual(state.buttons.map(button=>button.top),Array(3).fill(state.buttons[0].top));
    assert.ok(state.buttons[0].right<state.buttons[1].left && state.buttons[1].right<state.buttons[2].left);
    assert.ok(Math.abs(state.right-state.buttons[2].right-16)<=1, JSON.stringify(state));
    if(process.env.GRIDEA_UI_SCREENSHOTS){
     fs.mkdirSync(process.env.GRIDEA_UI_SCREENSHOTS,{recursive:true});
     fs.writeFileSync(path.join(process.env.GRIDEA_UI_SCREENSHOTS,'editor-'+mode+'.png'),(await win.webContents.capturePage()).toPNG());
    }
    console.log('PASS single-row, right-aligned editor actions',mode,JSON.stringify(state));
   }
  }

  if(process.env.GRIDEA_TEST_MONACO) console.log(await run(${JSON.stringify('(' + require('./fixtures/monaco-runtime.cjs').toString() + ')()')}));
  if(process.env.GRIDEA_TEST_SHORTCUT_COLORS){
    const cssDebug=win.webContents.debugger;await cssDebug.sendCommand('DOM.enable');await cssDebug.sendCommand('CSS.enable');
    for(const mode of ['light','dark']){
      const result=await run("("+${JSON.stringify(require('./fixtures/shortcut-colors-runtime.cjs').toString())}+")("+JSON.stringify(mode)+")");
      const dom=await cssDebug.sendCommand('DOM.getDocument');const row=await cssDebug.sendCommand('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'.keyboard-container .list-item'});
      await cssDebug.sendCommand('CSS.forcePseudoState',{nodeId:row.nodeId,forcedPseudoClasses:['hover']});await delay(350);
      const hovered=await run("getComputedStyle(document.querySelector('.keyboard-container .list-item')).backgroundColor");
      assert.equal(hovered,mode==='dark'?'rgb(55, 55, 61)':'rgb(255, 255, 240)');
      if(process.env.GRIDEA_SHORTCUT_SCREENSHOTS){fs.mkdirSync(process.env.GRIDEA_SHORTCUT_SCREENSHOTS,{recursive:true});fs.writeFileSync(path.join(process.env.GRIDEA_SHORTCUT_SCREENSHOTS,mode+'.png'),(await win.webContents.capturePage()).toPNG())}
      console.log('PASS shortcut colors, contrast and hover',JSON.stringify(result));
      await cssDebug.sendCommand('CSS.forcePseudoState',{nodeId:row.nodeId,forcedPseudoClasses:[]});
    }
    await run("Array.from(document.querySelectorAll('[aria-label]')).find(el=>el.getAttribute('aria-label')===document.querySelector('#app').__vue__.$t('keyboardShortcuts')).click();true");
  }
  if(process.env.GRIDEA_TEST_UPLOAD_COLORS){
    const cssDebug=win.webContents.debugger;await cssDebug.sendCommand('DOM.enable');await cssDebug.sendCommand('CSS.enable');
    for(const mode of ['light','dark']){
      const result=await run("("+${JSON.stringify(require('./fixtures/upload-colors-runtime.cjs').toString())}+")("+JSON.stringify(mode)+")");
      const dom=await cssDebug.sendCommand('DOM.getDocument');const card=await cssDebug.sendCommand('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'.feature-uploader .ant-upload-select-picture-card'});
      await cssDebug.sendCommand('CSS.forcePseudoState',{nodeId:card.nodeId,forcedPseudoClasses:['hover']});await delay(350);
      if(mode==='dark'){console.log('Upload hover state',await run("JSON.stringify({theme:document.documentElement.dataset.theme,cards:Array.from(document.querySelectorAll('.feature-uploader .ant-upload-select-picture-card')).map(el=>({color:getComputedStyle(el).color,border:getComputedStyle(el).borderTopColor,hover:el.matches(':hover'),x:el.getBoundingClientRect().x}))})"));assert.equal(await run("getComputedStyle(document.querySelector('.feature-uploader .ant-upload-select-picture-card')).borderTopColor"),'rgb(232, 204, 105)')}
      if(process.env.GRIDEA_SHORTCUT_SCREENSHOTS){fs.mkdirSync(process.env.GRIDEA_SHORTCUT_SCREENSHOTS,{recursive:true});fs.writeFileSync(path.join(process.env.GRIDEA_SHORTCUT_SCREENSHOTS,'upload-'+mode+'.png'),(await win.webContents.capturePage()).toPNG())}
      console.log('PASS upload area colors, native illustration and hover',JSON.stringify(result));
      await cssDebug.sendCommand('CSS.forcePseudoState',{nodeId:card.nodeId,forcedPseudoClasses:[]});
    }
    await run("(()=>{function find(vm){if(typeof vm.handlePostSettingClick==='function')return vm;return vm.$children.map(find).find(Boolean)}find(document.querySelector('#app').__vue__).postSettingsVisible=false;return true})()");
  }
  if(process.env.GRIDEA_TEST_UI_RESOURCES){
    for(const mode of ['light','dark']){
      const result=await run("("+${JSON.stringify(require('./fixtures/ui-resources-runtime.cjs').toString())}+")("+JSON.stringify(mode)+","+JSON.stringify(process.env.GRIDEA_UI_BASELINE==='1')+")");
      if(process.env.GRIDEA_UI_SCREENSHOTS){
        fs.mkdirSync(process.env.GRIDEA_UI_SCREENSHOTS,{recursive:true});
        const shot=await win.webContents.capturePage(result.panel);
        fs.writeFileSync(path.join(process.env.GRIDEA_UI_SCREENSHOTS,mode+'.png'),shot.toPNG());
      }
      console.log('PASS UI resources',JSON.stringify(result));
    }
    await run("Array.from(document.querySelectorAll('[aria-label]')).find(el=>el.getAttribute('aria-label')===document.querySelector('#app').__vue__.$t('insertEmoji')).click();true");
  }
  const previewContent = ${JSON.stringify(['**Bold** :smile:', ...punctuationCases.map(([source]) => source)].join('\n\n'))};
  await run("(()=>{function find(vm){if(typeof vm.previewPost==='function')return vm;for(const child of vm.$children){const found=find(child);if(found)return found}}const editor=find(document.querySelector('#app').__vue__);editor.form.content="+JSON.stringify(previewContent)+";editor.previewPost();return true})()");
  await wait(()=>run("Array.from(document.querySelectorAll('strong')).some(el=>el.textContent==='Bold' && el.parentElement.textContent.includes('😄'))"));
  assert.deepEqual(await run("Array.from(document.querySelectorAll('.preview-container p')).slice(1).map(el=>el.innerHTML)"), ${JSON.stringify(punctuationCases.map(([, expected]) => expected))});
  console.log('PASS Chinese punctuation in the packaged editor preview');
  assert.equal(await run("window.gridea.localURL('file:///tmp/A%20B.png?v=42')"),'app-media://file/image?path=%2Ftmp%2FA%20B.png&v=42');
  assert.equal(await run("window.gridea.filePath(new File(['test'], 'sample.png'))"),'');
  console.log('PASS packaged Markdown preview, local image URLs and Monaco editor');
  if(process.env.GRIDEA_TEST_UI_RESOURCES && process.env.GRIDEA_UI_BASELINE!=='1') console.log(await run(${JSON.stringify('(' + require('./fixtures/ui-transition-runtime.cjs').toString() + ')()')}));
  assert.ok(!issues.some(issue=>/SharedArrayBuffer/i.test(JSON.stringify(issue))),JSON.stringify(issues));
  console.log('PASS no SharedArrayBuffer warnings with the sandbox enabled');
  const remote=await run("new Promise(r=>{window.gridea.receive('remote-detected',r,true);window.gridea.send('remote-detect')})");
  assert.equal(remote.success,false);
  assert.match(String(remote.message),/required/);
  console.log('PASS packaged deployment validation without network publishing');
  if(process.env.GRIDEA_TEST_VUE2_BINDINGS) console.log(await run(${JSON.stringify('(' + require('./fixtures/vue2-bindings-runtime.cjs').toString() + ')()')}));

  if(process.env.GRIDEA_TEST_MIGRATION_PAGES){
   const dir=${JSON.stringify(process.env.GRIDEA_UI_SCREENSHOTS || path.resolve(root, '../logs/vue3-pages'))};fs.mkdirSync(dir,{recursive:true});
   for(const mode of ['light','dark']) for(const page of ['articles','basic','menu','tags','setting','custom']){
    const state=await run(${JSON.stringify('(' + require('./fixtures/migration-pages-runtime.cjs').toString() + ')')}+'('+JSON.stringify(mode)+','+JSON.stringify(page)+')');
    fs.writeFileSync(path.join(dir,mode+'-'+page+'.png'),(await win.webContents.capturePage()).toPNG());
    console.log('PASS visible Vue 3 page',JSON.stringify(state));
    if(page==='custom'){
     const from=state.cards[0],to=state.cards[2];assert.equal(state.cards.length,3);
     const debug=win.webContents.debugger;
     await debug.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:from.x,y:from.y});
     await debug.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x:from.x,y:from.y,button:'left',clickCount:1});
     for(let step=1;step<=12;step++){await debug.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:from.x+(to.x-from.x)*step/12,y:from.y+(to.y-from.y)*step/12,button:'left',buttons:1});await delay(35)}
     await debug.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x:to.x,y:to.y,button:'left',clickCount:1});await delay(250);
     assert.deepEqual(await run("(()=>{const find=vm=>typeof vm.configItemKey==='function'?vm:vm.$children.map(find).find(Boolean);return find(document.querySelector('#app').__vue__).form.migrationLinks.map(x=>x.name)})()"),['B','C','A']);
     console.log('PASS native mouse drag reorders custom cards',mode);
    }
   }
  }
  console.log('MEMORY',JSON.stringify(app.getAppMetrics().map(m=>({type:m.type,workingSetKiB:m.memory.workingSetSize}))));
  clearTimeout(watchdog);app.quit();

 }catch(e){console.error(e);try{const win=BrowserWindow.getAllWindows()[0];require('node:fs').writeFileSync(${JSON.stringify(path.resolve(root,'../logs/vue3-failure.png'))},(await win.webContents.capturePage()).toPNG());console.error(await win.webContents.executeJavaScript('document.body.innerText.slice(0,1800)'))}catch(_){}app.exit(1)}
});
`)
 const phases=process.env.GRIDEA_TEST_DRAFT_RECOVERY ? ['write','recover'] : [''];
 for(const phase of phases){
  const result=spawnSync(require(path.join(root,'node_modules/electron')), [harness],{env:{...process.env,GRIDEA_TEST_HOME:temp,GRIDEA_SWITCH_BUILD:build,GRIDEA_DRAFT_TEST_PHASE:phase},encoding:'utf8',timeout:60000});
  console.log((result.stdout||'').split('\n').filter(s=>s.includes('PASS') || s.startsWith('MEMORY')).join('\n'));
  const passed=phase==='write' ? result.signal==='SIGKILL' && (result.stdout||'').includes('snapshots flushed') : result.status===0;
  if(!passed){console.error((result.stdout||'').slice(-6000));console.error((result.stderr||'').slice(-2500));throw Error('Package test failed '+result.status)}
 }
} finally {fs.rmSync(temp,{recursive:true,force:true})}
