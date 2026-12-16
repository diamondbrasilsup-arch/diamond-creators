'use strict';
document.documentElement.classList.add('js');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hubTabs=[...document.querySelectorAll('[data-panel]')];
const hubPanels=[...document.querySelectorAll('.hub-panel')];
function openPanel(id,{scroll=false,focus=false,updateHash=true}={}){
 const tab=hubTabs.find(button=>button.dataset.panel===id);if(!tab)return;
 hubTabs.forEach(button=>{const active=button===tab;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});
 hubPanels.forEach(panel=>panel.hidden=panel.id!==id);
 if(updateHash)history.replaceState(null,'',`#${id}`);
 if(focus)tab.focus({preventScroll:true});
 if(scroll)document.querySelector('.hub-tabs').scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'start'});
}
hubTabs.forEach((tab,index)=>{
 tab.addEventListener('click',()=>openPanel(tab.dataset.panel));
 tab.addEventListener('keydown',event=>{let next;if(event.key==='ArrowRight')next=(index+1)%hubTabs.length;if(event.key==='ArrowLeft')next=(index+hubTabs.length-1)%hubTabs.length;if(event.key==='Home')next=0;if(event.key==='End')next=hubTabs.length-1;if(next!==undefined){event.preventDefault();openPanel(hubTabs[next].dataset.panel,{focus:true});}});
});
document.querySelectorAll('[data-open-panel]').forEach(button=>button.addEventListener('click',()=>openPanel(button.dataset.openPanel,{scroll:true,focus:true})));
function openHashPanel(){const id=location.hash.slice(1);const legacy={programa:'comissoes',comunidade:'duvidas',participar:'duvidas'};openPanel(legacy[id]||id,{updateHash:false});}
addEventListener('hashchange',openHashPanel);openHashPanel();
const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
document.querySelector('#sale-value').addEventListener('input',event=>{const value=Number(event.target.value);const valid=Number.isFinite(value)&&value>=1&&value<=100000;event.target.setCustomValidity(valid?'':'Informe um valor entre R$ 1 e R$ 100.000.');for(const rate of [25,35,40])document.querySelector(`#calc-${rate}`).textContent=valid?money.format(value*rate/100):'—';});
const questions=[...document.querySelectorAll('.faq-list details')];
questions.forEach(question=>question.addEventListener('toggle',()=>{if(question.open)questions.forEach(other=>{if(other!==question)other.open=false;});}));
document.querySelector('#faq-search').addEventListener('input',event=>{const query=normalize(event.target.value.trim());let count=0;questions.forEach(d=>{d.hidden=!normalize(d.textContent).includes(query);if(!d.hidden)count++;});document.querySelector('#faq-result').textContent=query?(count?`${count} resposta${count===1?'':'s'} encontrada${count===1?'':'s'}.`:'Nenhuma resposta encontrada. Tente “comissão”, “amostra” ou “comunidade”.'):'Toque na pergunta para ver a resposta.';});
const products=window.DIAMOND_PRODUCTS||[];
const tabContainer=document.querySelector('#product-tabs');
const productSearch=document.querySelector('#product-search');
const productFilter=document.querySelector('#product-filter');
const catalogResult=document.querySelector('#catalog-result');
const stage=document.querySelector('#product-stage');
const productDialog=document.querySelector('#product-dialog');
let selectedProduct=products[0],visibleLimit=6,filteredProducts=products,activeView=0,productTrigger=null;
let modelViewer=null,modelGeneration=0,modelMode=false,modelReady=false;
const more=document.createElement('button');more.type='button';more.className='button catalog-more';more.textContent='Ver mais produtos';tabContainer.after(more);
const bundle=document.createElement('div');bundle.className='bundle-stage';bundle.hidden=true;stage.append(bundle);
const viewControls=document.createElement('div');viewControls.className='product-view-controls';viewControls.hidden=true;stage.append(viewControls);
const viewStatus=document.createElement('p');viewStatus.className='view-status';viewStatus.setAttribute('aria-live','polite');viewStatus.hidden=true;stage.append(viewStatus);
const modelModes=document.createElement('div');modelModes.className='product-display-modes';modelModes.hidden=true;modelModes.setAttribute('role','group');modelModes.setAttribute('aria-label','Modo de visualização do produto');modelModes.innerHTML='<button type="button" data-display-mode="photos" aria-pressed="true">Fotos originais</button><button type="button" data-display-mode="3d" aria-pressed="false">Ver em 3D</button>';stage.append(modelModes);
const modelStage=document.createElement('div');modelStage.className='product-model-stage';modelStage.hidden=true;
const modelCanvas=document.createElement('canvas');modelCanvas.id='product-3d-canvas';modelCanvas.width=640;modelCanvas.height=480;modelCanvas.dataset.state='idle';modelStage.append(modelCanvas);
const modelLoading=document.createElement('p');modelLoading.className='product-model-loading';modelLoading.setAttribute('role','status');modelLoading.textContent='Preparando a visualização 3D…';modelStage.append(modelLoading);stage.append(modelStage);
const modelActions=document.createElement('div');modelActions.className='product-model-actions';modelActions.hidden=true;modelActions.setAttribute('role','group');modelActions.setAttribute('aria-label','Controles de rotação 3D');modelActions.innerHTML='<button type="button" data-model-action="left" aria-label="Girar produto para a esquerda">Esquerda</button><button type="button" data-model-action="reset">Voltar à frente</button><button type="button" data-model-action="right" aria-label="Girar produto para a direita">Direita</button>';stage.append(modelActions);
const modelNotice=document.createElement('p');modelNotice.className='product-model-notice';modelNotice.hidden=true;modelNotice.setAttribute('aria-live','polite');document.querySelector('#product-explorer').after(modelNotice);
function hasModelViews(p){return Boolean(p&&!p.bundleImages&&p.views?.length===3&&new Set(p.views.map(v=>v.src)).size===3&&[0,120,240].every(angle=>p.views.some(v=>Number.isFinite(v.azimuth)&&Math.abs(((v.azimuth%360)+360)%360-angle)<.1&&v.crop?.length===4&&v.crop.every(Number.isFinite))));}
function galleryHint(){const p=selectedProduct;return p?.views?.length>1?'Arraste para alternar as fotos originais da embalagem':p?.bundleImages?'Apresentação dos produtos que compõem o conjunto':'Amplie para conhecer os detalhes da embalagem';}
function showPhotos(message=''){
 modelGeneration++;if(modelViewer)modelViewer.destroy();modelViewer=null;modelMode=false;modelReady=false;
 modelStage.hidden=true;modelActions.hidden=true;modelLoading.hidden=true;modelCanvas.dataset.state=message?'error':'idle';stage.classList.remove('is-3d');
 document.querySelector('#product-image').hidden=Boolean(selectedProduct?.bundleImages);bundle.hidden=!selectedProduct?.bundleImages;
 modelModes.querySelectorAll('[data-display-mode]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.displayMode==='photos'));b.disabled=false;});
 document.querySelector('.stage-hint').textContent=galleryHint();modelNotice.textContent=message;modelNotice.hidden=!message;
}
function modelFallbackMessage(error){return error?.name==='WebGLUnavailable'?'O 3D não está disponível neste navegador. Você pode consultar e ampliar as fotos originais abaixo.':'Não foi possível preparar o 3D deste produto. As fotos originais continuam disponíveis para consulta e ampliação.';}
async function showModel(){
 const p=selectedProduct;if(modelMode||!hasModelViews(p))return;
 const generation=++modelGeneration;modelMode=true;modelReady=false;modelStage.hidden=false;modelLoading.hidden=false;modelActions.hidden=true;modelCanvas.dataset.state='loading';stage.classList.add('is-3d');
 document.querySelector('#product-image').hidden=true;bundle.hidden=true;
 modelModes.querySelectorAll('[data-display-mode]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.displayMode==='3d'));b.disabled=b.dataset.displayMode==='3d';});
 modelNotice.textContent='Visualização 3D baseada em fotos; geometria aproximada. Confira os rótulos nas fotos originais.';modelNotice.hidden=false;
 document.querySelector('.stage-hint').textContent='Arraste para girar em 360°; use as setas do teclado ou os controles.';
 let viewer;
 try{
  if(typeof window.DiamondProduct3D!=='function')throw Object.assign(new Error('Renderizador indisponível.'),{name:'WebGLUnavailable'});
  viewer=new window.DiamondProduct3D();modelViewer=viewer;
  modelCanvas.setAttribute('aria-label',`Representação 3D aproximada de ${productLabel(p)}. Arraste ou use as setas do teclado para girar.`);
  await viewer.mount(modelCanvas,{shape:p.shape||'jar',views:p.views.map(v=>({src:v.src,azimuth:v.azimuth,crop:v.crop})),onError:error=>{if(modelReady&&generation===modelGeneration&&selectedProduct?.id===p.id)showPhotos(modelFallbackMessage(error));}});
  if(generation!==modelGeneration||selectedProduct?.id!==p.id||!modelMode){viewer.destroy();return;}
  modelReady=true;modelLoading.hidden=true;modelActions.hidden=false;modelCanvas.dataset.state='ready';
  modelModes.querySelector('[data-display-mode="3d"]').disabled=false;
 }catch(error){if(generation!==modelGeneration||selectedProduct?.id!==p.id)return;showPhotos(modelFallbackMessage(error));}
}
modelModes.querySelector('[data-display-mode="photos"]').addEventListener('click',()=>showPhotos());
modelModes.querySelector('[data-display-mode="3d"]').addEventListener('click',showModel);
modelActions.querySelectorAll('[data-model-action]').forEach(button=>button.addEventListener('click',()=>{if(!modelReady||!modelViewer)return;const action=button.dataset.modelAction;if(action==='reset')modelViewer.reset();else modelViewer.rotate(action==='left'?-20:20);}));
modelCanvas.addEventListener('webglcontextlost',event=>{if(!modelMode)return;event.preventDefault();showPhotos('A visualização 3D foi interrompida pelo navegador. As fotos originais continuam disponíveis.');});
if(productFilter){const categories=[...new Set(products.map(p=>p.category))].sort((a,b)=>a.localeCompare(b,'pt-BR'));productFilter.innerHTML='<option value="">Todas as categorias</option>'+categories.map(c=>`<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');}
function productLabel(p){return `${p.name}${p.variant?' '+p.variant:''}`;}
function renderCatalog(){
 const query=normalize(productSearch?.value.trim()||'');const category=productFilter?.value||'';
 filteredProducts=products.filter(p=>(!category||p.category===category)&&normalize([p.name,p.variant,p.category,p.intro,...p.ingredients.map(i=>i.name)].join(' ')).includes(query));
 const shown=filteredProducts.slice(0,visibleLimit);
 tabContainer.innerHTML=shown.map(p=>{const images=p.bundleImages||[p.image];return `<button class="catalog-card" type="button" data-product="${escapeHTML(p.id)}" aria-pressed="${p.id===selectedProduct?.id}"><span class="catalog-card-image ${images.length>1?'catalog-bundle':''}">${images.map(src=>`<img src="${escapeHTML(src)}" alt="" loading="lazy" width="160" height="180">`).join('')}</span><span class="catalog-card-copy"><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(p.variant||p.category)}</small></span></button>`;}).join('');
 catalogResult.textContent=filteredProducts.length?`Mostrando ${shown.length} de ${filteredProducts.length} apresentações do catálogo.`:'Nenhum produto encontrado. Tente outro nome, ingrediente ou categoria.';
 more.hidden=shown.length>=filteredProducts.length;more.textContent=`Ver mais produtos (${filteredProducts.length-shown.length})`;
 document.querySelectorAll('[data-product]').forEach(b=>b.addEventListener('click',()=>{productTrigger=b;showProduct(b.dataset.product);productDialog.showModal();productDialog.scrollTop=0;}));
}
productSearch?.addEventListener('input',()=>{visibleLimit=6;renderCatalog();});productFilter?.addEventListener('change',()=>{visibleLimit=6;renderCatalog();});more.addEventListener('click',()=>{visibleLimit+=6;renderCatalog();});
function showView(index){
 if(modelMode)showPhotos();
 const p=selectedProduct;const views=p.views?.length?p.views:[{src:p.image,label:'Frente da embalagem'}];activeView=(index+views.length)%views.length;const view=views[activeView];
 const image=document.querySelector('#product-image');image.src=view.src;image.alt=`${productLabel(p)} — ${view.label}`;image.draggable=false;
 viewControls.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.view)===activeView)));
 viewStatus.textContent=view.label;
}
function showProduct(id){
 const p=products.find(p=>p.id===id);if(!p)return;showPhotos();selectedProduct=p;activeView=0;
 document.querySelector('#product-dialog-title').textContent=productLabel(p);
 document.querySelectorAll('[data-product]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.product===id)));
 const img=document.querySelector('#product-image');img.classList.toggle('creatine',p.id==='creatina');img.hidden=Boolean(p.bundleImages);
 bundle.hidden=!p.bundleImages;bundle.innerHTML=(p.bundleImages||[]).map((src,i)=>`<img src="${escapeHTML(src)}" alt="${escapeHTML(p.name)}, item ${i+1}">`).join('');
 stage.classList.toggle('has-bundle',Boolean(p.bundleImages));
 const views=p.views||[];viewControls.hidden=views.length<2;viewStatus.hidden=views.length<2;
 modelModes.hidden=!hasModelViews(p);stage.classList.toggle('has-model',hasModelViews(p));
 viewControls.innerHTML=views.map((v,i)=>`<button type="button" data-view="${i}" aria-pressed="${i===0}">${escapeHTML(v.label)}</button>`).join('');
 viewControls.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(Number(b.dataset.view))));showView(0);
 document.querySelector('#product-category').textContent=p.category.toUpperCase();
 document.querySelector('#product-information').innerHTML=`<p class="eyebrow">${escapeHTML(p.category)}</p><h3>${escapeHTML(p.name)}${p.variant?` <span>${escapeHTML(p.variant)}</span>`:''}</h3><p class="product-format">${escapeHTML(p.format)}</p><p class="product-intro">${escapeHTML(p.intro)}</p>${p.imageNote?`<p class="image-note">${escapeHTML(p.imageNote)}</p>`:''}<div class="info-tabs" role="group" aria-label="Informações de ${escapeHTML(p.name)}"><button type="button" data-info="formula" aria-pressed="true">A fórmula</button><button type="button" data-info="argument" aria-pressed="false">Como apresentar</button><button type="button" data-info="ideas" aria-pressed="false">Ideias de conteúdo</button></div><div id="product-detail"></div><p class="product-care">${escapeHTML(p.care)}</p>`;
 document.querySelectorAll('[data-info]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-info]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));showInfo(b.dataset.info);}));showInfo('formula');
 document.querySelector('.stage-hint').textContent=galleryHint();
}
function showInfo(info){const p=selectedProduct;const panel=document.querySelector('#product-detail');if(info==='formula')panel.innerHTML=p.ingredients.map(i=>`<div class="ingredient"><h4>${escapeHTML(i.name)}</h4><p>${escapeHTML(i.role)}</p></div>`).join('');if(info==='argument')panel.innerHTML=`<div class="product-argument"><span>UM PONTO DE PARTIDA PARA SEU VÍDEO</span><p>${escapeHTML(p.argument)}</p></div>`;if(info==='ideas')panel.innerHTML=`<span class="ideas-label">ADAPTE AO SEU JEITO DE CRIAR</span><ul class="content-ideas">${p.contentIdeas.map(i=>`<li>${escapeHTML(i)}</li>`).join('')}</ul>`;}
renderCatalog();if(selectedProduct)showProduct(selectedProduct.id);
let dragStart=null;
stage.addEventListener('pointerdown',event=>{if(modelMode||event.target.closest('button')||!selectedProduct?.views||selectedProduct.views.length<2)return;dragStart={x:event.clientX,y:event.clientY,id:event.pointerId};if(event.pointerType!=='touch')stage.setPointerCapture(event.pointerId);});
stage.addEventListener('pointerup',event=>{if(!dragStart||modelMode||dragStart.id!==event.pointerId)return;const dx=event.clientX-dragStart.x,dy=event.clientY-dragStart.y;if(Math.abs(dx)>25&&Math.abs(dx)>Math.abs(dy))showView(activeView+(dx<0?1:-1));dragStart=null;});stage.addEventListener('pointercancel',()=>dragStart=null);
document.querySelector('#zoom-product').addEventListener('click',()=>{if(!selectedProduct)return;const image=document.querySelector('#enlarged-image');const p=selectedProduct;image.src=p.views?.[activeView]?.src||p.image;image.alt=`${productLabel(p)}, embalagem ampliada`;document.querySelector('#enlarged-caption').textContent=`${productLabel(p)} · ${p.format}${p.bundleImages?' · Imagem de um dos itens do conjunto.':''}`;document.querySelector('#image-dialog').showModal();});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>{const dialog=b.closest('dialog');dialog.close();if(b.dataset.explore!==undefined)openPanel('produtos',{scroll:true,focus:true});}));
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',event=>{if(event.target===d){const r=d.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)d.close();}}));
productDialog.addEventListener('close',()=>{showPhotos();if(productTrigger?.isConnected)productTrigger.focus({preventScroll:true});});
