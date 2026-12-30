/* TbAi 0.4.3: bounded local raster decode. Never fetch URLs or call a model. */
(function () {
  'use strict';
  var MAX_BYTES=20*1024*1024, MAX_PIXELS=64000000, MAX_SIDE=65535, OUTPUT_BYTES=4*1024*1024;
  function need(ok,message){if(!ok)throw Error(message);}
  /* Pure-JS BMP decoder: browser createImageBitmap() is not reliable for BMP in WebView2.
     Handles BITMAPCOREHEADER(12), BITMAPINFOHEADER(40), V4(108)/V5(124);
     BI_RGB and BI_BITFIELDS; 1/4/8/16/24/32 bpp; palette, row padding, bottom-up and masks. */
  function bmpInfo(b){
    var n=b.length,v=new DataView(b.buffer,b.byteOffset,b.byteLength);
    function u16(at){need(at>=0&&at+2<=n,'BMP文件头不完整');return v.getUint16(at,true);}
    function i32(at){need(at>=0&&at+4<=n,'BMP文件头不完整');return v.getInt32(at,true);}
    function u32(at){need(at>=0&&at+4<=n,'BMP文件头不完整');return v.getUint32(at,true);}
    need(n>=26&&b[0]===66&&b[1]===77,'BMP标识无效');
    var off=u32(10),dsize=u32(14),width,height,planes,bits,compression=0;
    need(dsize>=12&&dsize<=124&&14+dsize<=n,'BMP DIB头无效');
    if(dsize===12){width=u16(18);height=u16(20);planes=u16(22);bits=u16(24);}
    else{width=i32(18);height=i32(22);planes=u16(26);bits=u16(28);compression=u32(30);}
    var absH=Math.abs(height);
    need(planes===1,'BMP平面数不支持');
    need(width>0&&height!==0&&absH<=MAX_SIDE&&width<=MAX_PIXELS/absH,'BMP尺寸或像素预算无效');
    need([1,4,8,16,24,32].indexOf(bits)>=0,'BMP位深不支持：'+bits);
    need(compression===0||compression===3,'BMP压缩方式不支持（仅未压缩与BITFIELDS）');
    need(!(bits<=8&&compression===3),'BMP索引色BITFIELDS组合不支持');
    var maskR=0,maskG=0,maskB=0,maskA=0,paletteAt=14+dsize;
    if(compression===3){
      if(dsize>=52){maskR=u32(54);maskG=u32(58);maskB=u32(62);if(dsize>=56)maskA=u32(66);}
      else{
        maskR=u32(paletteAt);maskG=u32(paletteAt+4);maskB=u32(paletteAt+8);paletteAt+=12;
        /* Some writers append a fourth (alpha) mask after the classic three. */
        if(off>=paletteAt+4&&n>=paletteAt+4){maskA=u32(paletteAt);paletteAt+=4;}
      }
      need(maskR&&maskG&&maskB,'BMP颜色掩码无效');
    }
    var palette=null,paletteCount=0;
    if(bits<=8){
      paletteCount=dsize>=40?u32(46):0;
      if(paletteCount===0)paletteCount=1<<bits;
      need(paletteCount<=256,'BMP调色板过大');
      var entry=dsize===12?3:4;
      need(paletteAt+paletteCount*entry<=n,'BMP调色板不完整');
      palette=new Uint8Array(paletteCount*4);
      for(var i=0;i<paletteCount;i++){var p=paletteAt+i*entry;palette[i*4]=b[p+2];palette[i*4+1]=b[p+1];palette[i*4+2]=b[p];palette[i*4+3]=255;}
    }
    var stride=Math.floor((width*bits+31)/32)*4;
    need(off>=14+dsize&&off+stride*absH<=n,'BMP像素数据不完整');
    return {width:width,height:absH,topDown:height<0,bits:bits,off:off,stride:stride,compression:compression,maskR:maskR,maskG:maskG,maskB:maskB,maskA:maskA,palette:palette,paletteCount:paletteCount};
  }
  function decodeBmp(b){
    var q=bmpInfo(b),w=q.width,h=q.height,rgba=new Uint8ClampedArray(w*h*4);
    function ch(value,mask){
      if(!mask)return 0;
      var shift=0,m=mask>>>0;
      while(m&&(m&1)===0){m>>>=1;shift++;}
      var count=0,t=m;while(t){count++;t>>>=1;}
      return Math.round(((value>>>shift)&m)*255/((1<<count)-1));
    }
    for(var y=0;y<h;y++){
      var row=q.topDown?y:(h-1-y),rowAt=q.off+y*q.stride;
      for(var x=0;x<w;x++){
        var at=(row*w+x)*4,r=0,g=0,bl=0,a=255,p;
        if(q.bits===24){p=rowAt+x*3;bl=b[p];g=b[p+1];r=b[p+2];}
        else if(q.bits===32){
          p=rowAt+x*4;var word=(b[p]|b[p+1]<<8|b[p+2]<<16|b[p+3]<<24)>>>0;
          if(q.compression===3){r=ch(word,q.maskR);g=ch(word,q.maskG);bl=ch(word,q.maskB);if(q.maskA)a=ch(word,q.maskA);}
          else{bl=b[p];g=b[p+1];r=b[p+2];}
        }
        else if(q.bits===16){
          var word16=b[rowAt+x*2]|b[rowAt+x*2+1]<<8;
          if(q.compression===3){r=ch(word16,q.maskR);g=ch(word16,q.maskG);bl=ch(word16,q.maskB);if(q.maskA)a=ch(word16,q.maskA);}
          else{r=Math.round((word16>>10&31)*255/31);g=Math.round((word16>>5&31)*255/31);bl=Math.round((word16&31)*255/31);}
        }
        else{
          var val=q.bits===8?b[rowAt+x]:q.bits===4?(x%2===0?b[rowAt+(x>>1)]>>4:b[rowAt+(x>>1)]&15):b[rowAt+(x>>3)]>>(7-(x&7))&1;
          need(val<q.paletteCount,'BMP调色板索引越界');
          r=q.palette[val*4];g=q.palette[val*4+1];bl=q.palette[val*4+2];
        }
        rgba[at]=r;rgba[at+1]=g;rgba[at+2]=bl;rgba[at+3]=a;
      }
    }
    return {data:rgba,width:w,height:h};
  }
  function header(b){
    var v=new DataView(b.buffer,b.byteOffset,b.byteLength),n=b.length,w=0,h=0,mime='';
    function has(at,count){need(at>=0&&at+count<=n,'图片头部不完整');}
    function u16(at){has(at,2);return v.getUint16(at,true);}
    function u32(at){has(at,4);return v.getUint32(at,true);}
    function str(at,count){has(at,count);return String.fromCharCode.apply(null,b.subarray(at,at+count));}
    if(n>=24&&str(0,8)==='\x89PNG\r\n\x1a\n'){need(str(12,4)==='IHDR','PNG缺少IHDR');mime='image/png';w=v.getUint32(16);h=v.getUint32(20);}
    else if(n>=10&&/^GIF8[79]a$/.test(str(0,6))){mime='image/gif';w=u16(6);h=u16(8);}
    else if(n>=26&&str(0,2)==='BM'){var bi=bmpInfo(b);mime='image/bmp';w=bi.width;h=bi.height;}
    else if(n>=30&&str(0,4)==='RIFF'&&str(8,4)==='WEBP'){
      mime='image/webp';var type=str(12,4);
      if(type==='VP8X'){w=1+b[24]+b[25]*256+b[26]*65536;h=1+b[27]+b[28]*256+b[29]*65536;}
      else if(type==='VP8L'){need(b[20]===47,'WebP VP8L头无效');w=1+b[21]+((b[22]&63)<<8);h=1+(b[22]>>6)+(b[23]<<2)+((b[24]&15)<<10);}
      else if(type==='VP8 '){need(b[23]===157&&b[24]===1&&b[25]===42,'WebP VP8头无效');w=u16(26)&16383;h=u16(28)&16383;}
      else throw Error('WebP编码不支持');
    }else if(n>=4&&b[0]===255&&b[1]===216){
      mime='image/jpeg';var p=2;
      while(p<n){while(p<n&&b[p]===255)p++;has(p,1);var marker=b[p++];if(marker===217||marker===218)break;if(marker===1||(marker>=208&&marker<=215))continue;has(p,2);var len=v.getUint16(p);need(len>=2,'JPEG段长度无效');has(p,len);
        if([192,193,194,195,197,198,199,201,202,203,205,206,207].indexOf(marker)>=0){need(len>=8,'JPEG尺寸无效');h=v.getUint16(p+3);w=v.getUint16(p+5);break;}p+=len;}
    }else throw Error('仅支持实际PNG/JPEG/WebP/GIF/BMP图片');
    need(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0,'图片尺寸无效');
    need(w<=MAX_SIDE&&h<=MAX_SIDE&&w<=MAX_PIXELS/h,'图片超过6400万像素或65535像素单边上限');
    return {width:w,height:h,mime:mime};
  }
  root.__tbaiNormalizeImage=async function(dataUrl){
    need(typeof dataUrl==='string'&&dataUrl.length<=Math.ceil(MAX_BYTES/3)*4+64,'原图超过20 MiB');
    var match=/^data:(image\/(?:png|jpeg|webp|gif|bmp|x-ms-bmp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
    need(match&&match[2].length%4===0,'图片data URL或base64格式无效');
    var text=atob(match[2]);need(text.length>0&&text.length<=MAX_BYTES,'原图超过20 MiB');need(btoa(text)===match[2],'图片base64补位不规范');
    var bytes=Uint8Array.from(text,function(c){return c.charCodeAt(0);});var meta=header(bytes);need(meta.mime===match[1]||(meta.mime==='image/bmp'&&match[1]==='image/x-ms-bmp'),'图片MIME与实际格式不符');
    var bitmap,source,expired=false,timeout,ow,oh;
    try{
      if(meta.mime==='image/bmp'){
        var decoded=decodeBmp(bytes);ow=decoded.width;oh=decoded.height;
        need(ow>0&&oh>0&&ow<=MAX_SIDE&&oh<=MAX_SIDE&&ow<=MAX_PIXELS/oh,'解码后的图片尺寸超过限制');
        var src=document.createElement('canvas');src.width=ow;src.height=oh;
        var sctx=src.getContext('2d');need(sctx,'无法创建本地图片画布');
        var img=sctx.createImageData(ow,oh);img.data.set(decoded.data);sctx.putImageData(img,0,0);
        source=src;
      }else{
        var blob=new Blob([bytes],{type:meta.mime});
        var decode=createImageBitmap(blob).then(function(value){if(expired){value.close();throw Error('图片解码已取消');}return value;});
        bitmap=await Promise.race([decode,new Promise(function(resolve,reject){timeout=setTimeout(function(){expired=true;reject(Error('图片解码超时'));},20000);})]);
        clearTimeout(timeout);ow=bitmap.width;oh=bitmap.height;
        need(ow>0&&oh>0&&ow<=MAX_SIDE&&oh<=MAX_SIDE&&ow<=MAX_PIXELS/oh,'解码后的图片尺寸超过限制');
        source=bitmap;
      }
      var scale=Math.min(1,Math.sqrt(4194304/(ow*oh)),8192/Math.max(ow,oh));
      var w=Math.max(1,Math.floor(ow*scale)),h=Math.max(1,Math.floor(oh*scale));
      var canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');need(ctx,'无法创建本地图片画布');
      var output='',outputSize=0,format=meta.mime==='image/jpeg'?'image/jpeg':'image/png';
      for(var attempt=0;attempt<5;attempt++){
        canvas.width=w;canvas.height=h;ctx.clearRect(0,0,w,h);if(format==='image/jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);}ctx.drawImage(source,0,0,w,h);
        output=canvas.toDataURL(format,0.9);outputSize=Math.floor((output.length-output.indexOf(',')-1)*3/4)-(output.endsWith('==')?2:output.endsWith('=')?1:0);
        if(outputSize<=OUTPUT_BYTES)break;
        if(attempt<4){w=Math.max(1,Math.floor(w*0.8));h=Math.max(1,Math.floor(h*0.8));}
      }
      canvas.width=canvas.height=1;need(outputSize<=OUTPUT_BYTES,'图片压缩后仍超过4 MiB，请裁剪后重试');
      return {dataUrl:output,width:w,height:h,originalWidth:ow,originalHeight:oh,sourceBytes:bytes.length,outputBytes:outputSize,sourceMime:meta.mime,note:(meta.mime==='image/gif'?'GIF仅发送第一帧；':meta.mime==='image/bmp'?'BMP已本地解码；':'')+ow+'×'+oh+' → '+w+'×'+h+'；'+(bytes.length/1048576).toFixed(2)+' → '+(outputSize/1048576).toFixed(2)+' MiB'};
    }finally{clearTimeout(timeout);if(bitmap)bitmap.close();}
  };
})();
