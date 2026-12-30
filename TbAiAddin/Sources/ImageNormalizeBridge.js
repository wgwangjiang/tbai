/* Private bounded one-job mailbox. Native generation owns acceptance. */
(function(){
 'use strict';var busy=false,last='',dead=false;
 if(typeof root.__tbaiImageBridgeDispose==='function')root.__tbaiImageBridgeDispose();
 var timer=setInterval(function(){
  var owner=window.toolWindowsById&&window.toolWindowsById['TbAi.Pane'];
  if(!owner||(owner.shadowDom||owner.bodyElement||owner)!==root){dispose();return;}
  if(busy||dead)return;
  var request=root.querySelector('#tbaiImageRequest'),result=root.querySelector('#tbaiImageResult');if(!request||!result)return;
  var raw=request.value;if(!raw||raw===last)return;last=raw;
  var q;try{if(raw.length>28000000)throw Error('图片请求超过上限');q=JSON.parse(raw);if(typeof q.id!=='string'||typeof q.dataUrl!=='string')throw Error('图片请求无效');}catch(e){result.value=JSON.stringify({id:(q&&q.id)||'',error:String(e.message)});return;}
  busy=true;request.value='';last='';
  Promise.resolve().then(function(){return root.__tbaiNormalizeImage(q.dataUrl);}).then(function(r){
   if(!dead)result.value=JSON.stringify({id:q.id,dataUrl:r.dataUrl,note:r.note,sourceBytes:r.sourceBytes,width:r.width,height:r.height});
  }).catch(function(e){if(!dead)result.value=JSON.stringify({id:q.id,error:String(e.message||e)});}).finally(function(){busy=false;});
 },100);
 function dispose(){dead=true;clearInterval(timer);if(root.__tbaiImageBridgeDispose===dispose)delete root.__tbaiImageBridgeDispose;}
 root.__tbaiImageBridgeDispose=dispose;
})();
