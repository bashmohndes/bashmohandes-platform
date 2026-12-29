// بطاقة مصطلح منشور معتمد فقط. النطق الصوتي بمحرك نطق المتصفح.
export function renderTermCard(term){
  const card=document.createElement("section"); card.className="card";
  const title=document.createElement("h3"); title.lang="en";
  title.textContent=term.en+(term.ipa?"  "+term.ipa:"");
  const speak=document.createElement("button");
  speak.type="button"; speak.className="btn small"; speak.textContent="🔊 استمع للنطق";
  speak.onclick=()=>{
    if(!("speechSynthesis" in window)){speak.textContent="النطق غير متاح في هذا المتصفح";return;}
    const u=new SpeechSynthesisUtterance(term.en); u.lang="en-US"; speechSynthesis.speak(u);
  };
  const ar=document.createElement("p"); ar.textContent=term.ar+" — "+(term.definition||"");
  card.append(title,speak,ar);
  const add=(label,vals)=>{ if(vals&&vals.length){const p=document.createElement("p");p.className="muted";p.textContent=label+": "+vals.join("، ");card.appendChild(p);} };
  add("مترادفات",term.synonyms); add("متضادات",term.antonyms); add("كلمات خادعة متشابهة",term.confusables);
  if(term.example){const ex=document.createElement("p");ex.lang="en";ex.textContent=term.example;card.appendChild(ex);}
  if(term.example_ar){const exa=document.createElement("p");exa.textContent=term.example_ar;card.appendChild(exa);}
  return card;
}
