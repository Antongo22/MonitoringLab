// Explanations also discuss alternatives and output fields. Only mark text
// that actually occurs in the source, preserving escapes and whitespace.
export function ranges(code,key){
 if(!key)return []
 if(key==='='&&code.includes('=~'))return []
 const word=key.replaceAll('"','\\"')
 const needle=code.includes(key)?key:code.includes(word)?word:null
 if(needle){
  const at=code.indexOf(needle)
  return [[at,at+needle.length]]
 }
 if(/^[\[\]{} …и]+$/.test(key)){
  return [...code].flatMap((c,i)=>'{}[]'.includes(c)&&key.includes(c)?[[i,i+1]]:[])
 }
 if(key==='targets = [ ]'){
  const i=code.indexOf('targets = [')
  if(i>=0)return [[i,i+11],[code.indexOf(']',i),code.indexOf(']',i)+1]]
 }
 const prefix=key.split(/…| \)/)[0]
 if(prefix!==key&&code.includes(prefix)){
  const start=code.indexOf(prefix)
  const end=prefix.startsWith('"')?code.lastIndexOf('"'):code.lastIndexOf(')')-(key.startsWith('rate')&&code.startsWith('sum')?1:0)
  if(end>=start)return [[start,end+1]]
 }
 return []
}
