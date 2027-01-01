// Convert the course's own syntax example into a single lesson for both readers.
export function guide(n,lessons,sample){
 return {...lessons[n-1],...sample}
}

export function guideMarkdown(g){
 const inline=s=>'`'+s+'`'
 const block=(lang,s)=>['```'+lang,s.trimEnd(),'```'].join('\n')
 return [
  '### Перед практикой',
  g.tools.map(([key,meaning])=>'- '+inline(key)+' — '+meaning).join('\n'),
  '**Пример.** '+g.title+' · '+inline(g.origin),
  ...(g.input?[g.input.startsWith('GET ')?block('text',g.input):g.input]:[]),
  block(g.lang,g.source),
  '**Предскажи результат.** '+g.question,
  g.choices.map(c=>'- '+inline(c)).join('\n'),
  '<details><summary>Сверить прогноз</summary>',
  inline(g.choices[g.correct])+' — '+g.why,
  '</details>',
  '**С чего начать в заготовке**\n\n'+g.transfer,
  '**Как проверить себя**\n\n'+g.check
 ].join('\n\n')
}
