import {prepare} from './src/preparation.js'
import {guideMarkdown} from './src/guide.js'
import {practice} from './src/course.js'
import {syntax} from './src/syntax.js'
import {topics} from './src/topics.js'
import {writeFileSync,readdirSync,readFileSync} from 'node:fs'

const code=text=>['```text',text,'```'].join('\n')
function breakdown({title,lang,input,code,out,rows,ask,answer},index){
 return [
  index?'<details><summary>'+title+'</summary>':'#### '+title,
  input,['```'+lang,code,'```'].join('\n'),
  rows.map(([token,text])=>'- `'+token+'` — '+text).join('\n'),
  '**Результат примера.** '+out,'**'+ask+'** '+answer,
  ...(index?['</details>']:[])
 ].join('\n\n')
}
const numbered=list=>list.map((line,i)=>(i+1)+'. '+line).join('\n')
const number=n=>String(n).padStart(2,'0')
for(const [i,p] of practice.entries()){
 const id=number(i+1),t=topics[i],dir='../starters/'+id
 const files=readdirSync(dir).sort()
 const [example,out,why]=t.mini,[issue,bad,good,fix]=t.error
 const text=[
  '# '+id+'. '+p.title,p.goal,p.minutes+' мин · '+files.map(f=>'['+f+'](../work/'+id+'/'+f+')').join(' · '),
  '## Теория','### С нуля. '+t.title,t.base,t.tool,'### Минимальный пример',code(example),why,'Пример результата',code(out),
  '### Как читать запись',...t.syntax.map(([k,v])=>'- `'+k+'` — '+v+'.'),t.detail,
  '### Разбор синтаксиса',...syntax[id].map(breakdown),
  '### Где попробовать пример',
  t.kind.startsWith('PromQL')?'Однострочное выражение можно запустить в [Prometheus](http://127.0.0.1:19098/query) после старта стенда. Введи запрос в поле выражения и нажми Execute (выполнить). Это не меняет файлы заданий.':
  t.kind.startsWith('LogQL')?'В редакторе урока запусти запрос целиком. В примере несколько строк образуют одно выражение. Если ты уже начал решение, можно оставить его и открыть интерактивный опыт.':
  'Образец нужен для чтения. Файл задания имеет свои ограничения. Нажми «Опыт» в редакторе, чтобы менять входные данные без записи в свою работу.',
  '### '+t.walk,t.kind,code(t.lines.map(([line])=>line).join('\n')),numbered(t.lines.map(([,note])=>note)),t.result,
  '### '+issue,'До исправления',code(bad),'После исправления',code(good),fix,
  '**Проверь себя.** '+t.quiz[0],'**Разбор.** '+t.quiz[1],
  '## Входные данные',p.input,
  ...files.flatMap(f=>['Исходный файл `'+f+'`',code(readFileSync(dir+'/'+f,'utf8').trimEnd())]),
  'Пиши в редакторе урока. Браузер передаст номер '+id+' и прочитает файлы из `work/'+id+'`. Дополнительные параметры, переменные и новые файлы не нужны.',
  '## Что нужно сделать',numbered(p.steps),'## Ожидаемый результат',code(p.expected),
  '### Самопроверка и повторный запуск',p.verify,
  '«Запустить» показывает результат. «Проверить» сверяет все файлы и ставит отметку только при успехе. «Данные» показывают протокол последней попытки из `sandbox/'+id+'/last.txt`.',
  '## Подсказка',p.hint,i===14?'После проверки открой «Итоги курса».':'[Следующий урок]('+number(i+2)+'.md)'
 ].join('\n\n')+'\n'
 writeFileSync('../lessons/'+id+'.md',text.replace('\n## ',()=>'\n'+guideMarkdown(prepare(i+1))+'\n\n## '))
}
