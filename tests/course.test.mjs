import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(process.env.COURSE_HTML||'index.html','utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const key='neuroseti2_course_v1';
function boot(saved){
 const storage=new Map(saved?[[key,JSON.stringify(saved)]]:[]), els=new Map(), alerts=[];
 const element=(id)=>{if(!els.has(id))els.set(id,{textContent:'',innerHTML:'',value:'',style:{},classList:{toggle(){},add(){},remove(){}},focus(){}});return els.get(id)};
 const document={getElementById:element,body:element('body')};
 const c=vm.createContext({document,window:{scrollTo(){}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},alert:m=>alerts.push(m),confirm:()=>true,console});
 vm.runInContext(js,c);
 return {c,run:code=>vm.runInContext(code,c),element,alerts};
}
test('public build contains no instructor guide or exemplar answers',()=>{assert.doesNotMatch(html,/teacherBtn|Эталонный ответ|^schedule:|^script:|^answer:/m)});
test('four wrong answers are scored, but not credited',()=>{let {run,element}=boot();run('openLesson(0); setTab("quiz"); COURSE[0].quiz.forEach((q,i)=>choose(i,(q[2]+1)%q[1].length));checkQuiz()');assert.equal(element('progressText').textContent,'0 из 4');assert.match(element('content').innerHTML,/0 из 4/);});
test('3/4 passes; a later failed retake does not erase the pass',()=>{const {run,element}=boot();run('openLesson(0);setTab("quiz");COURSE[0].quiz.forEach((q,i)=>choose(i,i===0?(q[2]+1)%q[1].length:q[2]));checkQuiz()');assert.equal(element('progressText').textContent,'1 из 4');run('retryQuiz();COURSE[0].quiz.forEach((q,i)=>choose(i,(q[2]+1)%q[1].length));checkQuiz()');assert.equal(element('progressText').textContent,'1 из 4')});
test('incomplete attempt does not pass; legacy bad pass is removed while notes survive',()=>{const {run,element}=boot({completed:[true,false,false,false],answers:{0:{0:0,1:1,2:0,3:0}},notes:{0:'Моя заметка'}});assert.equal(element('progressText').textContent,'0 из 4');run('openLesson(1);setTab("quiz");checkQuiz()');assert.equal(element('progressText').textContent,'0 из 4');run('openLesson(0);setTab("practice")');assert.match(element('content').innerHTML,/Моя заметка/)});
test('invalid imported backup leaves existing note intact',async()=>{const {run,element}=boot({completed:[false,false,false,false],notes:{0:'Храню'}});await run(`importData({target:{files:[{size:45,text:async()=>JSON.stringify({app:"neuroseti2",version:99,data:{}})}],value:"file"}})`);run('openLesson(0);setTab("practice")');assert.match(element('content').innerHTML,/Храню/)});

test('valid current backup round trip restores verified pass and notes',async()=>{
 const a=boot();a.run('openLesson(0);setTab("quiz");COURSE[0].quiz.forEach((q,i)=>choose(i,q[2]));checkQuiz()');
 const backup=JSON.stringify({app:'neuroseti2',version:2,data:{...a.run('state'),notes:{0:'Проверка'}}});
 const b=boot();
 b.c.backup=backup;
 await b.run('importData({target:{files:[{size:backup.length,text:async()=>backup}],value:"file"}})');
 assert.equal(b.element('progressText').textContent,'1 из 4');
 b.run('openLesson(0);setTab("practice")');
 assert.match(b.element('content').innerHTML,/Проверка/);
});
test('all four lessons have valid quizzes and enough content',()=>{
 const {run}=boot();
 assert.equal(run('COURSE.length'),4);
 assert.ok(run('COURSE.every(l=>l.source && l.task && l.topics.length && l.prompts.length && l.quiz.length>=4 && l.quiz.every(q=>Number.isInteger(q[2]) && q[2]>=0 && q[2]<q[1].length))'));
});
