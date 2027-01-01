import {syntax} from './syntax.js'

const symbols={
 '|':['Следующий этап LogQL','{job="portal"} | json','Разбери выбранные строки как JSON.'],
 '|=':['Поиск подстроки','{job="portal"} |= "200"','Оставь строки с указанным текстом.'],
 '=~':['Сравнение с регулярным выражением','status=~"200|404"','Вертикальная черта внутри выражения разделяет варианты.'],
 '=':['Точное значение метки','up{job="node"}','Выбираем группу node.'],
 '==':['Числовое сравнение','up == 0','Без bool остаются только подходящие ряды.'],
 ',':['Разделитель','{job="portal", env="lab"}','Оба условия действуют одновременно. В JSON запятая разделяет поля или элементы.'],
 ':':['Разделитель в JSON','"expr": "up"','Слева имя поля, справа значение.'],
 '[':['Начало интервала или массива','rate(campus_requests_total[1m])','В PromQL берём данные за минуту. В JSON скобки ограничивают массив.'],
 ']':['Конец интервала или массива','[1m]','В запросе 1m означает одну минуту.'],
 '(':['Начало аргумента','count(up)','Внутри скобок указано выражение для подсчёта.'],
 ')':['Конец аргумента','sum(up)','Суммируем значения выбранных рядов.'],
 json:['Извлечение полей','{job="portal"} | json','После разбора можно отбирать события по полям JSON.'],
 by:['Группировка','sum by (job) (up)','Каждое значение job получит отдельную сумму.'],
 sum:['Сумма значений рядов','sum(up)','Для значений 0 и 1 получим число успешных опросов среди целей.'],
 rate:['Средняя скорость роста счётчика в секунду','rate(campus_requests_total[1m])','Окно в одну минуту задаёт интервал расчёта.'],
 node_memory_MemTotal_bytes:['Общий объём памяти в байтах','node_memory_MemTotal_bytes / 1048576','После деления получаем МиБ.'],
}
symbols['{']=symbols['}']=['Граница объекта или селектора','up{job="node"}','Здесь скобки ограничивают фильтр. В JSON они объединяют поля объекта.']

export function explainSelection(file,line,from,to,id='01'){
 const raw=line.slice(from,to).trim()
 if(!raw)return
 const token=raw.length>2?raw.replace(/^["']|["',;:]$/g,''):raw
 const kind=file.split('.').pop().toUpperCase()
 if(file.endsWith('.json')&&['{','}','[',']'].includes(token)){
  const object='{}'.includes(token)
  return {kind,title:token,definition:object?'Граница объекта с именованными полями.':'Граница массива. Элементы идут по порядку.',example:'[{"title":"Узел"},{"title":"Портал"}]',explanation:'В массиве два объекта, в каждом по одному полю title.'}
 }
 const exact=Object.hasOwn(symbols,token)?symbols[token]:null
 if(exact){
  const [definition,example,explanation]=exact
  return {kind,title:token,definition,example,explanation}
 }
 const parts=[...syntax[id],...new Set(Object.values(syntax).flat())]
 for(const part of parts){
  const row=part.rows.find(([key])=>key===raw||key.split(/[^a-zA-Z0-9_$.-]+/).includes(token))
  if(row)return {kind,title:row[0],definition:row[1],example:part.code,explanation:'Пример · '+part.out}
 }
}
