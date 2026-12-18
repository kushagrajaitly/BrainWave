'use strict';
const rules=[
 [/flat[- ]plate|leading edge|external flow|boundary layer/i,'flat plate boundary layer leading edge',/flat[- ]plate|leading edge|boundary layer/i,/pipe flow|pipe diameter/i],
 [/pipes?|ducts?|internal flow|moody|darcy|head loss/i,'pipe flow diameter friction factor',/pipes?|ducts?|moody|head loss/i,/flat plate|leading edge/i],
 [/jet.*(?:vane|elbow|plate)|elbow|vane|holding force/i,'momentum control volume force',/momentum|vane|elbow/i],
 [/manometer|submerged|hydrostatic/i,'hydrostatic pressure',/manometer|hydrostatic|submerged/i],
 [/rankine (?:oval|half)|potential flow/i,'potential flow source sink streamline',/rankine|streamline/i]
];
function intent(text){
 const matches=rules.filter(([r])=>r.test(text));
 return {expand:matches.map(r=>r[1]).join(' '),ambiguous:/^(?:explain |teach me |what is )?(?:the )?reynolds(?: number)?[?. ]*$/i.test(text.trim()),score(s){
 let v=0;for(const [, ,yes,no] of matches){if(yes.test(s))v+=.047;if(matches.length===1&&no?.test(s))v-=.06}
 if(matches.length&&/reynolds/i.test(text)&&/reynolds/i.test(s))v+=.036;
 if(/problem distribution|table of contents|subject index/i.test(s))v-=.08;
 return v}}
}
module.exports=intent;
