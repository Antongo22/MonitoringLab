import {Check,Copy} from 'lucide'
export function copyText(button,text,icon){
 button.onclick=async()=>{
  try{
   await navigator.clipboard.writeText(text)
   button.innerHTML=icon(Check,16)
   setTimeout(()=>button.innerHTML=icon(Copy,16),1300)
  }catch{
   const block=button.closest('.d-code')?.querySelector('pre')
   if(!block)return
   const range=document.createRange()
   range.selectNodeContents(block)
   window.getSelection().removeAllRanges()
   window.getSelection().addRange(range)
   button.title='Текст выделен. Скопируй его вручную.'
  }
 }
}
