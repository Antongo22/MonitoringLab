import file0 from '../../infra/prometheus.yml' with {type:'text'}
import file1 from '../../infra/config.alloy' with {type:'text'}
import file2 from '../../infra/portal.py' with {type:'text'}
import file3 from '../../infra/sources.yml' with {type:'text'}

const infra={
 'infra/prometheus.yml':{text:file0,description:'Частота сбора, группы portal и node, чтение дополнительных целей practice.'},
 'infra/config.alloy':{text:file1,description:'Alloy читает файл событий, задаёт метки потока и отправляет строки в Loki.'},
 'infra/portal.py':{text:file2,description:'Портал формирует счётчики, данные памяти и JSON-события. Найди обработчик и его ответ.'},
 'infra/sources.yml':{text:file3,description:'Grafana обращается к Prometheus и Loki по этим внутренним адресам.'}
}
const descriptions={
 "targets.json": "Адреса и метки для дополнительного опроса.",
 "panels.json": "Массив панелей Grafana. В каждой проверь заголовок, запрос и единицу измерения.",
 "source.json": "Тип и адрес источника данных Grafana.",
 "diagnosis.json": "Сводка одного события. Сверь путь, код и причину.",
 "rule.json": "Условие оповещения, метки и время ожидания."
}
export function references(id,original){
 const starters=Object.entries(original).map(([name,text])=>['starters/'+id+'/'+name,{text}])
 return {...Object.fromEntries(starters),...infra}
}
export function describeTreePath(path,id){
 const folders={
  MonitoringLab:['Проект','Дерево показывает файлы выбранного урока и исходники стенда.'],
  work:['Работа','Здесь сохраняются твои изменения. Запуск и проверка используют эту папку.'],
  ['work/'+id]:['Урок '+id,'Редактируй эти файлы и проверяй результат в терминале.','./lab run '+Number(id)],
  starters:['Заготовки','Копии начальных файлов для сравнения.'],
  ['starters/'+id]:['Начало урока '+id,'Кнопка восстановления берёт отсюда исходный текст текущего файла.'],
  infra:['Устройство стенда','Копии исходников на момент сборки интерфейса. Доступны для чтения.'],
 }
 if(folders[path])return folders[path]
 const name=path.split('/').pop()
 if(infra[path])return [name,infra[path].description]
 const text=descriptions[name]|| (name.endsWith('.logql')?'Запрос к журналам Loki. Выбери поток и отфильтруй события.':'Запрос к метрикам Prometheus. Проверь метки и единицы.')
 return [path.startsWith('starters/')?'Заготовка · '+name:name,text]
}
