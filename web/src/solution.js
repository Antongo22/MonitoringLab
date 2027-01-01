import './solution.css'

const lines=text=>text.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n')

// Align matching lines so an insertion does not flag every subsequent line.
// Only the small reference file controls the width of the table.
export function changes(work,solution){
 const a=lines(work),b=lines(solution)
 if(a.length>3000||b.length>3000)return [{from:1,to:1,before:a,after:b}]
 const width=b.length+1,score=new Uint16Array((a.length+1)*width)
 for(let i=a.length-1;i>=0;i--){
  for(let j=b.length-1;j>=0;j--){
   const k=i*width+j
   score[k]=a[i]===b[j]?1+score[k+width+1]:Math.max(score[k+width],score[k+1])
  }
 }
 const blocks=[]
 let i=0,j=0
 while(i<a.length||j<b.length){
  if(a[i]===b[j]){i++;j++;continue}
  const from=i,to=j
  while((i<a.length||j<b.length)&&a[i]!==b[j]){
   const k=i*width+j
   if(j===b.length||(i<a.length&&score[k+width]>=score[k+1]))i++
   else j++
  }
  blocks.push({from:from+1,to:to+1,before:a.slice(from,i),after:b.slice(to,j),context:a[from-1]})
 }
 return blocks
}

// Keep the indentation visible and emphasize a changed value inside a one-line replacement.
function highlightDifference(text,other,esc){
 if(other===undefined)return esc(text)
 let start=0,end=text.length,stop=other.length
 while(start<end&&text[start]===other[start])start++
 while(end>start&&stop>start&&text[end-1]===other[stop-1]){end--;stop--}
 if(start===end)return esc(text)
 // Include the whole token, e.g. false → true, even when the last letters agree.
 const word=char=>char&&/[\w-]/.test(char)
 while(word(text[start])&&word(text[start-1]))start--
 while(word(text[end-1])&&word(text[end]))end++
 const comment=text.indexOf('  #',start)
 if(comment>start&&comment<end)end=comment
 return esc(text.slice(0,start))+'<mark>'+esc(text.slice(start,end))+'</mark>'+esc(text.slice(end))
}

export function solutionView({lesson,files,work,esc,highlighted}){
 const rows=(list,start,sign,other)=>list.slice(0,80).map((text,index)=>
  `<div class="change-line"><span>${start+index}</span><span>${sign}</span><code>${highlightDifference(text,other,esc)||' '}</code></div>`
 ).join('')+(list.length>80?`<small>Ещё строк в твоём файле — ${list.length-80}</small>`:'')
 const block=({from,to,before,after,context})=>{
  const pair=before.length===1&&after.length===1
  const jump=before.length?from:Math.max(1,from-1)
  const position=before.length?'К строке '+jump:from===1?'В начало файла':'После строки '+jump
  return `<section class="change">
   <div class="change-head"><span>${before.length?after.length?'Замена':'Только в твоём файле':'Вставка'}</span>
    <button data-jump="${jump}">${position} ↗</button></div>
   ${!before.length&&context!==undefined?rows([context],from-1,''):''}
   ${before.length?`<div class="removed" aria-label="Твой код">${rows(before,from,'−',pair?after[0]:undefined)}</div>`:''}
   ${after.length?`<div class="added" aria-label="Эталон">${rows(after,to,'+',pair?before[0]:undefined)}</div>`:''}
  </section>`
 }
 const panels=Object.entries(files).map(([name,value])=>{
  const diff=changes(work[name]??'',value)
  return `<div data-panel="${esc(name)}">
   <h3>${esc(name)}</h3>
   ${diff.length?`<div class="diff-legend"><span>− Твой код</span><span>+ Эталон</span></div>
    ${diff.map(block).join('')}`:
    '<p class="identical">✓ Твой файл совпадает с эталоном.</p>'}
   <details><summary>Эталон целиком · ${esc(name)}</summary>${highlighted(value,name)}</details>
  </div>`
 }).join('')
 const tabs=Object.keys(files).map(name=>`<button data-solution="${esc(name)}">${esc(name)}</button>`).join('')
 return `<div class="solution">
  <p>${esc(lesson.transfer)}</p>
  <small>Здесь сравнивается текст. Другой вариант тоже может пройти проверку.</small>
  ${Object.keys(files).length>1?`<div class="solution-files">${tabs}</div>`:''}
  ${panels}
  <p>${esc(lesson.check)}</p>
  <button class="secondary" id="editWork">К своему коду</button>
 </div>`
}

export function bindSolution(body,file,edit){
 const tabs=body.querySelectorAll('[data-solution]')
 const panels=body.querySelectorAll('[data-panel]')
 const select=name=>{
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.solution===name))
  for(const panel of panels)panel.hidden=panel.dataset.panel!==name
 }
 for(const tab of tabs)tab.onclick=()=>select(tab.dataset.solution)
 for(const button of body.querySelectorAll('[data-jump]')){
  button.onclick=()=>edit(button.closest('[data-panel]').dataset.panel,+button.dataset.jump)
 }
 select(Array.from(panels).some(p=>p.dataset.panel===file)?file:panels[0].dataset.panel)
 body.querySelector('#editWork').onclick=()=>edit(body.querySelector('[data-panel]:not([hidden])').dataset.panel)
}
