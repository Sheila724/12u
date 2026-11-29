// Geradores: criam números novos a cada vez, para não dar para decorar
export const r=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
export const pick=a=>a[Math.floor(Math.random()*a.length)];
export const GENERATORS=[
{id:"g-quorum",t:"px",l:"N3",k:"mc",gen(){
 const n=r(3,8),a=r(1,n-1),b=n-a,qd=Math.random()<.35;
 const tot=n+(qd?1:0),q=Math.floor(tot/2)+1,va=a+(qd?1:0),vb=b;
 let q1=`Cluster Proxmox de ${n} nós, 1 voto cada${qd?", mais um QDevice (1 voto)":", sem QDevice"}. Uma falha de rede separa um grupo de ${a} nó(s) de outro de ${b} nó(s)${qd?`; o QDevice continua alcançável só pelo grupo de ${a}`:""}. Quais grupos mantêm quorum?`;
 let o,ans;
 if(a===b&&!qd){o=["Os dois, pois cada um tem metade","Só o grupo com o nó de menor ID","Nenhum: falta maioria","O grupo com mais VMs"];ans=2}
 else{o=[`Só o grupo de ${a}`,`Só o grupo de ${b}`,"Os dois","Nenhum"];ans=va>=q?0:vb>=q?1:3;if(a===b){o[0]=`Só o grupo de ${a} que alcança o QDevice`;o[1]=`Só o outro grupo de ${b}`}}
 const ex=`Votos esperados = ${tot}. Quorum = floor(${tot}/2)+1 = ${q}. Grupo de ${a}: ${va} voto(s)${va>=q?" ✓":""}. Grupo de ${b}: ${vb} voto(s)${vb>=q?" ✓":""}. Metade nunca é maioria; dois grupos nunca têm maioria ao mesmo tempo.`;
 return {q:q1,o,a:ans,p:ex,w:o.map((_,i)=>i===ans?"":"Refaça a conta: maioria estrita dos votos esperados.")}}},
{id:"g-ceph",t:"ceph",l:"N3",k:"num",gen(){
 if(Math.random()<.55){const s=pick([2,3]),L=r(8,40)*(s===3?2:3),R=L*s;
  return Math.random()<.5?{q:`Pool Ceph replicado com size=${s} ocupa ${R} TB brutos só com dados replicados. Sem overhead extra, quantos TB lógicos existem?`,ans:L,unit:"TB",p:`Lógico = bruto ÷ size = ${R} ÷ ${s} = ${L} TB. Na prática, planeje abaixo do nearfull (85%) e com folga para perder um host.`}
  :{q:`Você precisa guardar ${L} TB lógicos num pool replicado size=${s}. Quantos TB brutos isso consome, sem folga?`,ans:R,unit:"TB",p:`Bruto = lógico × size = ${L} × ${s} = ${R} TB.`}}
 const k=pick([4,6,8]),m=pick([2,3]),R=(k+m)*r(3,12),U=R*k/(k+m);
 return {q:`Pool Ceph erasure coded k=${k}, m=${m}. Os OSDs do pool somam ${R} TB brutos. Quanto é utilizável, sem folga?`,ans:U,unit:"TB",p:`Utilizável = bruto × k/(k+m) = ${R} × ${k}/${k+m} = ${U} TB. Esse pool tolera perder ${m} pedaços de cada objeto.`}}},
{id:"g-rpo",t:"bkp",l:"N3",k:"mc",gen(){
 const V=[["15 min",15],["1 h",60],["4 h",240],["24 h",1440]];
 if(Math.random()<.5){const R=pick(V),T=pick([["30 min",30],["2 h",120],["8 h",480]]);
  const o=[`Perder no máximo ${R[0]} de dados e voltar a operar em até ${T[0]}`,`Perder no máximo ${T[0]} de dados e voltar a operar em até ${R[0]}`,`Fazer backup a cada ${T[0]} e ter uptime de ${R[0]}`,`Limitar a replicação a ${R[0]} por dia`];
  return {q:`Um sistema tem RPO de ${R[0]} e RTO de ${T[0]}. O que isso significa?`,o,a:0,p:"RPO = quanto de dado se aceita perder (olha para trás, define a frequência de cópia). RTO = em quanto tempo o serviço volta (olha para frente, define o processo de restore).",w:["","Invertido.","Mistura conceitos.","Sem sentido."]}}
 const I2=pick(V),R=pick(V),ok=I2[1]<=R[1];
 const o=[`Sim: no pior caso perde-se até ${I2[0]}, dentro do RPO`,`Não: no pior caso perde-se até ${I2[0]}, acima do RPO`,"Sim, desde que o restore leve menos que o RPO","Não dá para saber sem o RTO"];
 return {q:`Uma cópia é feita a cada ${I2[0]}. Isso atende um RPO de ${R[0]}?`,o,a:ok?0:1,p:`Perda máxima ≈ intervalo entre cópias (${I2[0]}). Atende se intervalo ≤ RPO (${R[0]}). Tempo de restore é RTO, outro assunto.`,w:o.map((_,i)=>i>1?"Restore é RTO; RPO é sobre o intervalo entre cópias.":"")}}},
{id:"g-n1",t:"cap",l:"N3",k:"mc",gen(){
 const h=r(3,8),R=pick([256,384,512,768]),cap=(h-1)*R,D=Math.round(cap*(.75+Math.random()*.4)/32)*32,ok=D<=cap;
 const o=[`Sim: com um host fora sobram ${cap} GB, e ${D} GB cabem`,`Não: com um host fora sobram ${cap} GB, menos que ${D} GB`,`Sim, porque basta a soma de todos os hosts (${h*R} GB) ser maior que ${D} GB`,"Não dá para avaliar sem a CPU média"];
 return {q:`Cluster de ${h} hosts com ${R} GB de RAM cada. As VMs críticas, com reservas e picos, somam ${D} GB. Em memória, o cluster suporta N+1?`,o,a:ok?0:1,p:`N+1 = a carga cabe em N−1 hosts: (${h}−1) × ${R} = ${cap} GB disponíveis contra ${D} GB necessários. Na prática deixe margem para o overhead do hipervisor.`,w:o.map((_,i)=>i===2?"Critério errado: a conta é com um host a menos.":i===3?"RAM não se compartilha como CPU; a conta de memória decide sozinha.":"")}}},
{id:"g-raid",t:"stor",l:"N2",k:"num",gen(){
 const lv=pick([1,5,6,10]),s=pick([2,4,8,12]);let n=lv===1?2:lv===10?pick([4,6,8]):r(4,8),U,f;
 if(lv===1){U=s;f="1 disco"}else if(lv===5){U=(n-1)*s;f="1 disco"}else if(lv===6){U=(n-2)*s;f="2 discos quaisquer"}else{U=n/2*s;f="1 por espelho (até "+n/2+" se em espelhos diferentes)"}
 return {q:`RAID ${lv} com ${n} discos de ${s} TB. Qual a capacidade utilizável?`,ans:U,unit:"TB",p:`RAID ${lv}: ${lv===1?"espelho, capacidade de um disco":lv===5?"(n−1) × tamanho":lv===6?"(n−2) × tamanho":"(n/2) × tamanho"} = ${U} TB. Tolera perder ${f}.`}}}
];
