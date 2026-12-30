function englishTabs(){
 return `<div class="row wrap">${['单词','短语','短句与名句','短文背诵'].map((m,i)=>B(m,`mode=${i};deckKind='new';deckPage=0;deckFilter='';draw()`,i===mode?'active':'')).join('')}</div>`
}
