import {prepare} from './preparation.js'
import {highlightTree} from '@lezer/highlight'
import './workshop.css'

// Use the editor's parser without creating a second editor or changing its state.
export function exampleCode(text,parser,style,esc){
 let html='',pos=0
 highlightTree(parser.parse(text),style,(from,to,classes)=>{
  html+=esc(text.slice(pos,from))+'<span class="'+classes+'">'+esc(text.slice(from,to))+'</span>'
  pos=to
 })
 return '<pre class="guide-code"><code>'+html+esc(text.slice(pos))+'</code></pre>'
}

export function workshop({root,n,lab,switchFile,showHint,esc,codebox,highlighted,runSample}){
 const g=prepare(n)
 const list=rows=>'<dl class="guide-list">'+rows.map(([key,value])=>
  `<div><dt><code>${esc(key)}</code></dt><dd>${esc(value)}</dd></div>`).join('')+'</dl>'
 const files=Object.keys(lab.files).map(name=>`<button data-work="${esc(name)}">${esc(name)}</button>`).join('')
 // Preserve the original interactive instructions, including custom inputs and links.
 const [summary,links,...instructions]=root.children
 const boundary=instructions.findIndex(node=>node.tagName==='H2'&&node.textContent.startsWith('Ожидаемый результат'))
 const check=instructions.splice(boundary)
 root.innerHTML=`<div role="navigation" id="guideNav" aria-label="Разделы задания">
  ${['Основа','Пример','Практика','Проверка'].map((label,i)=>`<button data-section="${i}">${label}</button>`).join('')}
 </div>
 <section class="guide-section">
  <h2>Что понадобится</h2>${list(g.tools)}
 </section>
 <section class="guide-section">
  <h2>Пример · ${esc(g.title)}</h2>
  ${g.input?g.input.startsWith('GET ')?codebox(g.input):`<p>${esc(g.input)}</p>`:''}
  <small>${esc(g.origin)}</small>
  ${highlighted(g.source,g.lang)}
  <details><summary>Как читать этот пример</summary>${list(g.rows)}</details>
  <div class="guide-quiz" role="group" aria-label="Прогноз">
   <strong>${esc(g.question)}</strong>
   ${g.choices.map((choice,i)=>`<button data-guess="${i}" aria-pressed="false">${esc(choice)}</button>`).join('')}
   <div id="guessResult" role="status"></div>
  </div>
  ${runSample?'<div class="guide-buttons"><button id="runSample">Запустить пример</button><span>Отдельно от твоего кода, без зачёта</span></div>':''}
  <details><summary>Результат примера</summary>${codebox(g.out)}${g.note?`<p>${esc(g.note)}</p>`:''}</details>
 </section>
 <section class="guide-section">
  <h2>С чего начать в заготовке</h2>
  <div class="guide-buttons">Рабочие файлы ${files}</div>
  <div class="guide-transfer">${esc(g.transfer)}</div>
 </section>
 <section class="guide-section">
  <h3>Как проверить себя</h3><p>${esc(g.check)}</p>
  <p>«Запустить» покажет результат твоей работы. Для зачёта нажми «Проверить».${lab.hasSolution?' Кнопка «Решение» покажет различия с эталоном.':''}</p>
  <button id="guideHint" class="secondary">Перейти к подсказке</button>
 </section>`
 const nav=root.querySelector('#guideNav')
 const sections=Array.from(root.querySelectorAll('.guide-section'))
 sections[0].prepend(summary)
 sections[0].append(links)
 sections[2].append(...instructions)
 sections[3].prepend(...check)
 const top=el=>el.getBoundingClientRect().top
 const update=()=>{
  const bottom=root.clientHeight&&root.scrollTop+root.clientHeight>=root.scrollHeight-1
  const index=bottom?3:sections.reduce((selected,section,i)=>top(section)<=nav.getBoundingClientRect().bottom+4?i:selected,0)
  for(const button of nav.children)button.setAttribute('aria-current',+button.dataset.section===index?'location':'false')
 }
 for(const button of nav.children)button.onclick=()=>{
  root.scrollTop+=top(sections[+button.dataset.section])-nav.getBoundingClientRect().bottom
 }
 root.scrollTop=0
 root.onscroll=update
 update()
 const guess=index=>{
  lab.guess=index
  for(const button of root.querySelectorAll('[data-guess]'))button.setAttribute('aria-pressed',String(+button.dataset.guess===index))
  root.querySelector('#guessResult').textContent=(index===g.correct?'Верно. ':'Проверь ещё раз. ')+g.why
 }
 for(const button of root.querySelectorAll('[data-guess]'))button.onclick=()=>guess(+button.dataset.guess)
 if(lab.guess!==undefined)guess(lab.guess)
 if(runSample)root.querySelector('#runSample').onclick=runSample
 for(const button of root.querySelectorAll('[data-work]'))button.onclick=()=>switchFile(button.dataset.work)
 root.querySelector('#guideHint').onclick=showHint
}
