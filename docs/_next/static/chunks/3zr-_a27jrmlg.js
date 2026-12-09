(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,52760,a=>{"use strict";let b,c,d,e;var f=a.i(43476),g=a.i(75056),h=a.i(98903),i=a.i(31067),j=a.i(71645),k=a.i(88014),l=a.i(90072),m=a.i(38408);let n=new l.cE,o=new l.cE,p=new l.cE,q=new l.wq;function r(a,b,c){let d=n.setFromMatrixPosition(a.matrixWorld);d.project(b);let e=c.width/2,f=c.height/2;return[d.x*e+e,-(d.y*f)+f]}let s=a=>1e-10>Math.abs(a)?0:a;function t(a,b,c=""){let d="matrix3d(";for(let c=0;16!==c;c++)d+=s(b[c]*a.elements[c])+(15!==c?",":")");return c+d}let u=(d=[1,-1,1,1,1,-1,1,1,1,-1,1,1,1,-1,1,1],a=>t(a,d)),v=(e=a=>[1/a,1/a,1/a,1,-1/a,-1/a,-1/a,-1,1/a,1/a,1/a,1,1,1,1,1],(a,b)=>t(a,e(b),"translate(-50%,-50%)")),w=j.forwardRef(({children:a,eps:b=.001,style:c,className:d,prepend:e,center:f,fullscreen:g,portal:t,distanceFactor:w,sprite:x=!1,transform:y=!1,occlude:z,onOcclude:A,castShadow:B,receiveShadow:C,material:D,geometry:E,zIndexRange:F=[0x1000037,0],calculatePosition:G=r,as:H="div",wrapperClass:I,pointerEvents:J="auto",...K},L)=>{let{gl:M,camera:N,scene:O,size:P,raycaster:Q,events:R,viewport:S}=(0,m.f)(),[T]=j.useState(()=>document.createElement(H)),U=j.useRef(null),V=j.useRef(null),W=j.useRef(0),X=j.useRef([0,0]),Y=j.useRef(null),Z=j.useRef(null),$=(null==t?void 0:t.current)||R.connected||M.domElement.parentNode,_=j.useRef(null),aa=j.useRef(!1),ab=j.useMemo(()=>{var a;return z&&"blending"!==z||Array.isArray(z)&&z.length&&(a=z[0])&&"object"==typeof a&&"current"in a},[z]);j.useLayoutEffect(()=>{let a=M.domElement;z&&"blending"===z?(a.style.zIndex=`${Math.floor(F[0]/2)}`,a.style.position="absolute",a.style.pointerEvents="none"):(a.style.zIndex=null,a.style.position=null,a.style.pointerEvents=null)},[z]),j.useLayoutEffect(()=>{if(V.current){let a=U.current=k.createRoot(T);if(O.updateMatrixWorld(),y)T.style.cssText="position:absolute;top:0;left:0;pointer-events:none;overflow:hidden;";else{let a=G(V.current,N,P);T.style.cssText=`position:absolute;top:0;left:0;transform:translate3d(${a[0]}px,${a[1]}px,0);transform-origin:0 0;`}return $&&(e?$.prepend(T):$.appendChild(T)),()=>{$&&$.removeChild(T),a.unmount()}}},[$,y]),j.useLayoutEffect(()=>{I&&(T.className=I)},[I]);let ac=j.useMemo(()=>y?{position:"absolute",top:0,left:0,width:P.width,height:P.height,transformStyle:"preserve-3d",pointerEvents:"none"}:{position:"absolute",transform:f?"translate3d(-50%,-50%,0)":"none",...g&&{top:-P.height/2,left:-P.width/2,width:P.width,height:P.height},...c},[c,f,g,P,y]),ad=j.useMemo(()=>({position:"absolute",pointerEvents:J}),[J]);j.useLayoutEffect(()=>{var b,e;aa.current=!1,y?null==(b=U.current)||b.render(j.createElement("div",{ref:Y,style:ac},j.createElement("div",{ref:Z,style:ad},j.createElement("div",{ref:L,className:d,style:c,children:a})))):null==(e=U.current)||e.render(j.createElement("div",{ref:L,style:ac,className:d,children:a}))});let ae=j.useRef(!0);(0,h.f)(a=>{if(V.current){N.updateMatrixWorld(),V.current.updateWorldMatrix(!0,!1);let a=y?X.current:G(V.current,N,P);if(y||Math.abs(W.current-N.zoom)>b||Math.abs(X.current[0]-a[0])>b||Math.abs(X.current[1]-a[1])>b){var c;let b,d,e,f,g=(c=V.current,b=n.setFromMatrixPosition(c.matrixWorld),d=o.setFromMatrixPosition(N.matrixWorld),e=b.sub(d),f=N.getWorldDirection(p),e.angleTo(f)>Math.PI/2),h=!1;ab&&(Array.isArray(z)?h=z.map(a=>a.current):"blending"!==z&&(h=[O]));let i=ae.current;h?ae.current=function(a,b,c,d){let e=n.setFromMatrixPosition(a.matrixWorld),f=e.clone();f.project(b),q.set(f.x,f.y),c.setFromCamera(q,b);let g=c.intersectObjects(d,!0);if(g.length){let a=g[0].distance;return e.distanceTo(c.ray.origin)<a}return!0}(V.current,N,Q,h)&&!g:ae.current=!g,i!==ae.current&&(A?A(!ae.current):T.style.display=ae.current?"block":"none");let j=Math.floor(F[0]/2),k=z?ab?[F[0],j]:[j-1,0]:F;if(T.style.zIndex=`${function(a,b,c){if(b instanceof l.zm||b instanceof l.Sc){let d=n.setFromMatrixPosition(a.matrixWorld),e=o.setFromMatrixPosition(b.matrixWorld),f=d.distanceTo(e),g=(c[1]-c[0])/(b.far-b.near),h=c[1]-g*b.far;return Math.round(g*f+h)}}(V.current,N,k)}`,y){let[a,b]=[P.width/2,P.height/2],c=N.projectionMatrix.elements[5]*b,{isOrthographicCamera:d,top:e,left:f,bottom:g,right:h}=N,i=u(N.matrixWorldInverse),j=d?`scale(${c})translate(${s(-(h+f)/2)}px,${s((e+g)/2)}px)`:`translateZ(${c}px)`,k=V.current.matrixWorld;x&&((k=N.matrixWorldInverse.clone().transpose().copyPosition(k).scale(V.current.scale)).elements[3]=k.elements[7]=k.elements[11]=0,k.elements[15]=1),T.style.width=P.width+"px",T.style.height=P.height+"px",T.style.perspective=d?"":`${c}px`,Y.current&&Z.current&&(Y.current.style.transform=`${j}${i}translate(${a}px,${b}px)`,Z.current.style.transform=v(k,1/((w||10)/400)))}else{let b=void 0===w?1:function(a,b){if(b instanceof l.Sc)return b.zoom;if(!(b instanceof l.zm))return 1;{let c=n.setFromMatrixPosition(a.matrixWorld),d=o.setFromMatrixPosition(b.matrixWorld);return 1/(2*Math.tan(b.fov*Math.PI/180/2)*c.distanceTo(d))}}(V.current,N)*w;T.style.transform=`translate3d(${a[0]}px,${a[1]}px,0) scale(${b})`}X.current=a,W.current=N.zoom}}if(!ab&&_.current&&!aa.current)if(y){if(Y.current){let a=Y.current.children[0];if(null!=a&&a.clientWidth&&null!=a&&a.clientHeight){let{isOrthographicCamera:b}=N;if(b||E)K.scale&&(Array.isArray(K.scale)?K.scale instanceof l.cE?_.current.scale.copy(K.scale.clone().divideScalar(1)):_.current.scale.set(1/K.scale[0],1/K.scale[1],1/K.scale[2]):_.current.scale.setScalar(1/K.scale));else{let b=(w||10)/400,c=a.clientWidth*b,d=a.clientHeight*b;_.current.scale.set(c,d,1)}aa.current=!0}}}else{let b=T.children[0];if(null!=b&&b.clientWidth&&null!=b&&b.clientHeight){let a=1/S.factor,c=b.clientWidth*a,d=b.clientHeight*a;_.current.scale.set(c,d,1),aa.current=!0}_.current.lookAt(a.camera.position)}});let af=j.useMemo(()=>({vertexShader:y?void 0:`
          /*
            This shader is from the THREE's SpriteMaterial.
            We need to turn the backing plane into a Sprite
            (make it always face the camera) if "transfrom"
            is false.
          */
          #include <common>

          void main() {
            vec2 center = vec2(0., 1.);
            float rotation = 0.0;

            // This is somewhat arbitrary, but it seems to work well
            // Need to figure out how to derive this dynamically if it even matters
            float size = 0.03;

            vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
            vec2 scale;
            scale.x = length( vec3( modelMatrix[ 0 ].x, modelMatrix[ 0 ].y, modelMatrix[ 0 ].z ) );
            scale.y = length( vec3( modelMatrix[ 1 ].x, modelMatrix[ 1 ].y, modelMatrix[ 1 ].z ) );

            bool isPerspective = isPerspectiveMatrix( projectionMatrix );
            if ( isPerspective ) scale *= - mvPosition.z;

            vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale * size;
            vec2 rotatedPosition;
            rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
            rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
            mvPosition.xy += rotatedPosition;

            gl_Position = projectionMatrix * mvPosition;
          }
      `,fragmentShader:`
        void main() {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        }
      `}),[y]);return j.createElement("group",(0,i.f)({},K,{ref:V}),z&&!ab&&j.createElement("mesh",{castShadow:B,receiveShadow:C,ref:_},E||j.createElement("planeGeometry",null),D||j.createElement("shaderMaterial",{side:l.Vs,vertexShader:af.vertexShader,fragmentShader:af.fragmentShader})))});var x=l,y=l;let z=new y.VQ,A=new y.cE;class B extends y.Kx{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type="LineSegmentsGeometry",this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute("position",new y.ki([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute("uv",new y.ki([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(a){let b=this.attributes.instanceStart,c=this.attributes.instanceEnd;return void 0!==b&&(b.applyMatrix4(a),c.applyMatrix4(a),b.needsUpdate=!0),null!==this.boundingBox&&this.computeBoundingBox(),null!==this.boundingSphere&&this.computeBoundingSphere(),this}setPositions(a){let b;a instanceof Float32Array?b=a:Array.isArray(a)&&(b=new Float32Array(a));let c=new y.hC(b,6,1);return this.setAttribute("instanceStart",new y.Zq(c,3,0)),this.setAttribute("instanceEnd",new y.Zq(c,3,3)),this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(a,b=3){let c;a instanceof Float32Array?c=a:Array.isArray(a)&&(c=new Float32Array(a));let d=new y.hC(c,2*b,1);return this.setAttribute("instanceColorStart",new y.Zq(d,b,0)),this.setAttribute("instanceColorEnd",new y.Zq(d,b,b)),this}fromWireframeGeometry(a){return this.setPositions(a.attributes.position.array),this}fromEdgesGeometry(a){return this.setPositions(a.attributes.position.array),this}fromMesh(a){return this.fromWireframeGeometry(new y.nw(a.geometry)),this}fromLineSegments(a){let b=a.geometry;return this.setPositions(b.attributes.position.array),this}computeBoundingBox(){null===this.boundingBox&&(this.boundingBox=new y.VQ);let a=this.attributes.instanceStart,b=this.attributes.instanceEnd;void 0!==a&&void 0!==b&&(this.boundingBox.setFromBufferAttribute(a),z.setFromBufferAttribute(b),this.boundingBox.union(z))}computeBoundingSphere(){null===this.boundingSphere&&(this.boundingSphere=new y.L0),null===this.boundingBox&&this.computeBoundingBox();let a=this.attributes.instanceStart,b=this.attributes.instanceEnd;if(void 0!==a&&void 0!==b){let c=this.boundingSphere.center;this.boundingBox.getCenter(c);let d=0;for(let e=0,f=a.count;e<f;e++)A.fromBufferAttribute(a,e),d=Math.max(d,c.distanceToSquared(A)),A.fromBufferAttribute(b,e),d=Math.max(d,c.distanceToSquared(A));this.boundingSphere.radius=Math.sqrt(d),isNaN(this.boundingSphere.radius)&&console.error("THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.",this)}}toJSON(){}applyMatrix(a){return console.warn("THREE.LineSegmentsGeometry: applyMatrix() has been renamed to applyMatrix4()."),this.applyMatrix4(a)}}var C=l,D=a.i(8560);let E=parseInt(l.Tu.replace(/\D+/g,""));class F extends C.Zg{constructor(a){super({type:"LineMaterial",uniforms:C.SP.clone(C.SP.merge([D.O.common,D.O.fog,{worldUnits:{value:1},linewidth:{value:1},resolution:{value:new C.wq(1,1)},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}}])),vertexShader:`
				#include <common>
				#include <fog_pars_vertex>
				#include <logdepthbuf_pars_vertex>
				#include <clipping_planes_pars_vertex>

				uniform float linewidth;
				uniform vec2 resolution;

				attribute vec3 instanceStart;
				attribute vec3 instanceEnd;

				#ifdef USE_COLOR
					#ifdef USE_LINE_COLOR_ALPHA
						varying vec4 vLineColor;
						attribute vec4 instanceColorStart;
						attribute vec4 instanceColorEnd;
					#else
						varying vec3 vLineColor;
						attribute vec3 instanceColorStart;
						attribute vec3 instanceColorEnd;
					#endif
				#endif

				#ifdef WORLD_UNITS

					varying vec4 worldPos;
					varying vec3 worldStart;
					varying vec3 worldEnd;

					#ifdef USE_DASH

						varying vec2 vUv;

					#endif

				#else

					varying vec2 vUv;

				#endif

				#ifdef USE_DASH

					uniform float dashScale;
					attribute float instanceDistanceStart;
					attribute float instanceDistanceEnd;
					varying float vLineDistance;

				#endif

				void trimSegment( const in vec4 start, inout vec4 end ) {

					// trim end segment so it terminates between the camera plane and the near plane

					// conservative estimate of the near plane
					float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
					float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column
					float nearEstimate = - 0.5 * b / a;

					float alpha = ( nearEstimate - start.z ) / ( end.z - start.z );

					end.xyz = mix( start.xyz, end.xyz, alpha );

				}

				void main() {

					#ifdef USE_COLOR

						vLineColor = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

					#endif

					#ifdef USE_DASH

						vLineDistance = ( position.y < 0.5 ) ? dashScale * instanceDistanceStart : dashScale * instanceDistanceEnd;
						vUv = uv;

					#endif

					float aspect = resolution.x / resolution.y;

					// camera space
					vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
					vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

					#ifdef WORLD_UNITS

						worldStart = start.xyz;
						worldEnd = end.xyz;

					#else

						vUv = uv;

					#endif

					// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
					// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
					// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
					// perhaps there is a more elegant solution -- WestLangley

					bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

					if ( perspective ) {

						if ( start.z < 0.0 && end.z >= 0.0 ) {

							trimSegment( start, end );

						} else if ( end.z < 0.0 && start.z >= 0.0 ) {

							trimSegment( end, start );

						}

					}

					// clip space
					vec4 clipStart = projectionMatrix * start;
					vec4 clipEnd = projectionMatrix * end;

					// ndc space
					vec3 ndcStart = clipStart.xyz / clipStart.w;
					vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

					// direction
					vec2 dir = ndcEnd.xy - ndcStart.xy;

					// account for clip-space aspect ratio
					dir.x *= aspect;
					dir = normalize( dir );

					#ifdef WORLD_UNITS

						// get the offset direction as perpendicular to the view vector
						vec3 worldDir = normalize( end.xyz - start.xyz );
						vec3 offset;
						if ( position.y < 0.5 ) {

							offset = normalize( cross( start.xyz, worldDir ) );

						} else {

							offset = normalize( cross( end.xyz, worldDir ) );

						}

						// sign flip
						if ( position.x < 0.0 ) offset *= - 1.0;

						float forwardOffset = dot( worldDir, vec3( 0.0, 0.0, 1.0 ) );

						// don't extend the line if we're rendering dashes because we
						// won't be rendering the endcaps
						#ifndef USE_DASH

							// extend the line bounds to encompass  endcaps
							start.xyz += - worldDir * linewidth * 0.5;
							end.xyz += worldDir * linewidth * 0.5;

							// shift the position of the quad so it hugs the forward edge of the line
							offset.xy -= dir * forwardOffset;
							offset.z += 0.5;

						#endif

						// endcaps
						if ( position.y > 1.0 || position.y < 0.0 ) {

							offset.xy += dir * 2.0 * forwardOffset;

						}

						// adjust for linewidth
						offset *= linewidth * 0.5;

						// set the world position
						worldPos = ( position.y < 0.5 ) ? start : end;
						worldPos.xyz += offset;

						// project the worldpos
						vec4 clip = projectionMatrix * worldPos;

						// shift the depth of the projected points so the line
						// segments overlap neatly
						vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;
						clip.z = clipPose.z * clip.w;

					#else

						vec2 offset = vec2( dir.y, - dir.x );
						// undo aspect ratio adjustment
						dir.x /= aspect;
						offset.x /= aspect;

						// sign flip
						if ( position.x < 0.0 ) offset *= - 1.0;

						// endcaps
						if ( position.y < 0.0 ) {

							offset += - dir;

						} else if ( position.y > 1.0 ) {

							offset += dir;

						}

						// adjust for linewidth
						offset *= linewidth;

						// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
						offset /= resolution.y;

						// select end
						vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

						// back to clip space
						offset *= clip.w;

						clip.xy += offset;

					#endif

					gl_Position = clip;

					vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

					#include <logdepthbuf_vertex>
					#include <clipping_planes_vertex>
					#include <fog_vertex>

				}
			`,fragmentShader:`
				uniform vec3 diffuse;
				uniform float opacity;
				uniform float linewidth;

				#ifdef USE_DASH

					uniform float dashOffset;
					uniform float dashSize;
					uniform float gapSize;

				#endif

				varying float vLineDistance;

				#ifdef WORLD_UNITS

					varying vec4 worldPos;
					varying vec3 worldStart;
					varying vec3 worldEnd;

					#ifdef USE_DASH

						varying vec2 vUv;

					#endif

				#else

					varying vec2 vUv;

				#endif

				#include <common>
				#include <fog_pars_fragment>
				#include <logdepthbuf_pars_fragment>
				#include <clipping_planes_pars_fragment>

				#ifdef USE_COLOR
					#ifdef USE_LINE_COLOR_ALPHA
						varying vec4 vLineColor;
					#else
						varying vec3 vLineColor;
					#endif
				#endif

				vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

					float mua;
					float mub;

					vec3 p13 = p1 - p3;
					vec3 p43 = p4 - p3;

					vec3 p21 = p2 - p1;

					float d1343 = dot( p13, p43 );
					float d4321 = dot( p43, p21 );
					float d1321 = dot( p13, p21 );
					float d4343 = dot( p43, p43 );
					float d2121 = dot( p21, p21 );

					float denom = d2121 * d4343 - d4321 * d4321;

					float numer = d1343 * d4321 - d1321 * d4343;

					mua = numer / denom;
					mua = clamp( mua, 0.0, 1.0 );
					mub = ( d1343 + d4321 * ( mua ) ) / d4343;
					mub = clamp( mub, 0.0, 1.0 );

					return vec2( mua, mub );

				}

				void main() {

					#include <clipping_planes_fragment>

					#ifdef USE_DASH

						if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

						if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

					#endif

					float alpha = opacity;

					#ifdef WORLD_UNITS

						// Find the closest points on the view ray and the line segment
						vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
						vec3 lineDir = worldEnd - worldStart;
						vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

						vec3 p1 = worldStart + lineDir * params.x;
						vec3 p2 = rayEnd * params.y;
						vec3 delta = p1 - p2;
						float len = length( delta );
						float norm = len / linewidth;

						#ifndef USE_DASH

							#ifdef USE_ALPHA_TO_COVERAGE

								float dnorm = fwidth( norm );
								alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

							#else

								if ( norm > 0.5 ) {

									discard;

								}

							#endif

						#endif

					#else

						#ifdef USE_ALPHA_TO_COVERAGE

							// artifacts appear on some hardware if a derivative is taken within a conditional
							float a = vUv.x;
							float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
							float len2 = a * a + b * b;
							float dlen = fwidth( len2 );

							if ( abs( vUv.y ) > 1.0 ) {

								alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

							}

						#else

							if ( abs( vUv.y ) > 1.0 ) {

								float a = vUv.x;
								float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
								float len2 = a * a + b * b;

								if ( len2 > 1.0 ) discard;

							}

						#endif

					#endif

					vec4 diffuseColor = vec4( diffuse, alpha );
					#ifdef USE_COLOR
						#ifdef USE_LINE_COLOR_ALPHA
							diffuseColor *= vLineColor;
						#else
							diffuseColor.rgb *= vLineColor;
						#endif
					#endif

					#include <logdepthbuf_fragment>

					gl_FragColor = diffuseColor;

					#include <tonemapping_fragment>
					#include <${E>=154?"colorspace_fragment":"encodings_fragment"}>
					#include <fog_fragment>
					#include <premultiplied_alpha_fragment>

				}
			`,clipping:!0}),this.isLineMaterial=!0,this.onBeforeCompile=function(){this.transparent?this.defines.USE_LINE_COLOR_ALPHA="1":delete this.defines.USE_LINE_COLOR_ALPHA},Object.defineProperties(this,{color:{enumerable:!0,get:function(){return this.uniforms.diffuse.value},set:function(a){this.uniforms.diffuse.value=a}},worldUnits:{enumerable:!0,get:function(){return"WORLD_UNITS"in this.defines},set:function(a){!0===a?this.defines.WORLD_UNITS="":delete this.defines.WORLD_UNITS}},linewidth:{enumerable:!0,get:function(){return this.uniforms.linewidth.value},set:function(a){this.uniforms.linewidth.value=a}},dashed:{enumerable:!0,get:function(){return"USE_DASH"in this.defines},set(a){!!a!="USE_DASH"in this.defines&&(this.needsUpdate=!0),!0===a?this.defines.USE_DASH="":delete this.defines.USE_DASH}},dashScale:{enumerable:!0,get:function(){return this.uniforms.dashScale.value},set:function(a){this.uniforms.dashScale.value=a}},dashSize:{enumerable:!0,get:function(){return this.uniforms.dashSize.value},set:function(a){this.uniforms.dashSize.value=a}},dashOffset:{enumerable:!0,get:function(){return this.uniforms.dashOffset.value},set:function(a){this.uniforms.dashOffset.value=a}},gapSize:{enumerable:!0,get:function(){return this.uniforms.gapSize.value},set:function(a){this.uniforms.gapSize.value=a}},opacity:{enumerable:!0,get:function(){return this.uniforms.opacity.value},set:function(a){this.uniforms.opacity.value=a}},resolution:{enumerable:!0,get:function(){return this.uniforms.resolution.value},set:function(a){this.uniforms.resolution.value.copy(a)}},alphaToCoverage:{enumerable:!0,get:function(){return"USE_ALPHA_TO_COVERAGE"in this.defines},set:function(a){!!a!="USE_ALPHA_TO_COVERAGE"in this.defines&&(this.needsUpdate=!0),!0===a?(this.defines.USE_ALPHA_TO_COVERAGE="",this.extensions.derivatives=!0):(delete this.defines.USE_ALPHA_TO_COVERAGE,this.extensions.derivatives=!1)}}}),this.setValues(a)}}let G=E>=125?"uv1":"uv2",H=new x.$i,I=new x.cE,J=new x.cE,K=new x.$i,L=new x.$i,M=new x.$i,N=new x.cE,O=new x.nd,P=new x._i,Q=new x.cE,R=new x.VQ,S=new x.L0,T=new x.$i;function U(a,b,d){return T.set(0,0,-b,1).applyMatrix4(a.projectionMatrix),T.multiplyScalar(1/T.w),T.x=c/d.width,T.y=c/d.height,T.applyMatrix4(a.projectionMatrixInverse),T.multiplyScalar(1/T.w),Math.abs(Math.max(T.x,T.y))}class V extends x.kE{constructor(a=new B,b=new F({color:0xffffff*Math.random()})){super(a,b),this.isLineSegments2=!0,this.type="LineSegments2"}computeLineDistances(){let a=this.geometry,b=a.attributes.instanceStart,c=a.attributes.instanceEnd,d=new Float32Array(2*b.count);for(let a=0,e=0,f=b.count;a<f;a++,e+=2)I.fromBufferAttribute(b,a),J.fromBufferAttribute(c,a),d[e]=0===e?0:d[e-1],d[e+1]=d[e]+I.distanceTo(J);let e=new x.hC(d,2,1);return a.setAttribute("instanceDistanceStart",new x.Zq(e,1,0)),a.setAttribute("instanceDistanceEnd",new x.Zq(e,1,1)),this}raycast(a,d){let e,f,g=this.material.worldUnits,h=a.camera;null!==h||g||console.error('LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.');let i=void 0!==a.params.Line2&&a.params.Line2.threshold||0;b=a.ray;let j=this.matrixWorld,k=this.geometry,l=this.material;if(c=l.linewidth+i,null===k.boundingSphere&&k.computeBoundingSphere(),S.copy(k.boundingSphere).applyMatrix4(j),g)e=.5*c;else{let a=Math.max(h.near,S.distanceToPoint(b.origin));e=U(h,a,l.resolution)}if(S.radius+=e,!1!==b.intersectsSphere(S)){if(null===k.boundingBox&&k.computeBoundingBox(),R.copy(k.boundingBox).applyMatrix4(j),g)f=.5*c;else{let a=Math.max(h.near,R.distanceToPoint(b.origin));f=U(h,a,l.resolution)}R.expandByScalar(f),!1!==b.intersectsBox(R)&&(g?function(a,d){let e=a.matrixWorld,f=a.geometry,g=f.attributes.instanceStart,h=f.attributes.instanceEnd,i=Math.min(f.instanceCount,g.count);for(let f=0;f<i;f++){P.start.fromBufferAttribute(g,f),P.end.fromBufferAttribute(h,f),P.applyMatrix4(e);let i=new x.cE,j=new x.cE;b.distanceSqToSegment(P.start,P.end,j,i),j.distanceTo(i)<.5*c&&d.push({point:j,pointOnLine:i,distance:b.origin.distanceTo(j),object:a,face:null,faceIndex:f,uv:null,[G]:null})}}(this,d):function(a,d,e){let f=d.projectionMatrix,g=a.material.resolution,h=a.matrixWorld,i=a.geometry,j=i.attributes.instanceStart,k=i.attributes.instanceEnd,l=Math.min(i.instanceCount,j.count),m=-d.near;b.at(1,M),M.w=1,M.applyMatrix4(d.matrixWorldInverse),M.applyMatrix4(f),M.multiplyScalar(1/M.w),M.x*=g.x/2,M.y*=g.y/2,M.z=0,N.copy(M),O.multiplyMatrices(d.matrixWorldInverse,h);for(let d=0;d<l;d++){if(K.fromBufferAttribute(j,d),L.fromBufferAttribute(k,d),K.w=1,L.w=1,K.applyMatrix4(O),L.applyMatrix4(O),K.z>m&&L.z>m)continue;if(K.z>m){let a=K.z-L.z,b=(K.z-m)/a;K.lerp(L,b)}else if(L.z>m){let a=L.z-K.z,b=(L.z-m)/a;L.lerp(K,b)}K.applyMatrix4(f),L.applyMatrix4(f),K.multiplyScalar(1/K.w),L.multiplyScalar(1/L.w),K.x*=g.x/2,K.y*=g.y/2,L.x*=g.x/2,L.y*=g.y/2,P.start.copy(K),P.start.z=0,P.end.copy(L),P.end.z=0;let i=P.closestPointToPointParameter(N,!0);P.at(i,Q);let l=x.rB.lerp(K.z,L.z,i),n=l>=-1&&l<=1,o=N.distanceTo(Q)<.5*c;if(n&&o){P.start.fromBufferAttribute(j,d),P.end.fromBufferAttribute(k,d),P.start.applyMatrix4(h),P.end.applyMatrix4(h);let c=new x.cE,f=new x.cE;b.distanceSqToSegment(P.start,P.end,f,c),e.push({point:f,pointOnLine:c,distance:b.origin.distanceTo(f),object:a,face:null,faceIndex:d,uv:null,[G]:null})}}}(this,h,d))}}onBeforeRender(a){let b=this.material.uniforms;b&&b.resolution&&(a.getViewport(H),this.material.uniforms.resolution.value.set(H.z,H.w))}}class W extends B{constructor(){super(),this.isLineGeometry=!0,this.type="LineGeometry"}setPositions(a){let b=a.length-3,c=new Float32Array(2*b);for(let d=0;d<b;d+=3)c[2*d]=a[d],c[2*d+1]=a[d+1],c[2*d+2]=a[d+2],c[2*d+3]=a[d+3],c[2*d+4]=a[d+4],c[2*d+5]=a[d+5];return super.setPositions(c),this}setColors(a,b=3){let c=a.length-b,d=new Float32Array(2*c);if(3===b)for(let e=0;e<c;e+=b)d[2*e]=a[e],d[2*e+1]=a[e+1],d[2*e+2]=a[e+2],d[2*e+3]=a[e+3],d[2*e+4]=a[e+4],d[2*e+5]=a[e+5];else for(let e=0;e<c;e+=b)d[2*e]=a[e],d[2*e+1]=a[e+1],d[2*e+2]=a[e+2],d[2*e+3]=a[e+3],d[2*e+4]=a[e+4],d[2*e+5]=a[e+5],d[2*e+6]=a[e+6],d[2*e+7]=a[e+7];return super.setColors(d,b),this}fromLine(a){let b=a.geometry;return this.setPositions(b.attributes.position.array),this}}class X extends V{constructor(a=new W,b=new F({color:0xffffff*Math.random()})){super(a,b),this.isLine2=!0,this.type="Line2"}}let Y=j.forwardRef(function({points:a,color:b=0xffffff,vertexColors:c,linewidth:d,lineWidth:e,segments:f,dashed:g,...h},k){var n,o;let p=(0,m.f)(a=>a.size),q=j.useMemo(()=>f?new V:new X,[f]),[r]=j.useState(()=>new F),s=(null==c||null==(n=c[0])?void 0:n.length)===4?4:3,t=j.useMemo(()=>{let d=f?new B:new W,e=a.map(a=>{let b=Array.isArray(a);return a instanceof l.cE||a instanceof l.$i?[a.x,a.y,a.z]:a instanceof l.wq?[a.x,a.y,0]:b&&3===a.length?[a[0],a[1],a[2]]:b&&2===a.length?[a[0],a[1],0]:a});if(d.setPositions(e.flat()),c){b=0xffffff;let a=c.map(a=>a instanceof l.Es?a.toArray():a);d.setColors(a.flat(),s)}return d},[a,f,c,s]);return j.useLayoutEffect(()=>{q.computeLineDistances()},[a,q]),j.useLayoutEffect(()=>{g?r.defines.USE_DASH="":delete r.defines.USE_DASH,r.needsUpdate=!0},[g,r]),j.useEffect(()=>()=>{t.dispose(),r.dispose()},[t]),j.createElement("primitive",(0,i.f)({object:q,ref:k},h),j.createElement("primitive",{object:t,attach:"geometry"}),j.createElement("primitive",(0,i.f)({object:r,attach:"material",color:b,vertexColors:!!c,resolution:[p.width,p.height],linewidth:null!=(o=null!=d?d:e)?o:1,dashed:g,transparent:4===s},h)))});var Z=Object.defineProperty;class ${constructor(){var a;let b,c;c=void 0,(b="symbol"!=typeof(a="_listeners")?a+"":a)in this?Z(this,b,{enumerable:!0,configurable:!0,writable:!0,value:c}):this[b]=c}addEventListener(a,b){void 0===this._listeners&&(this._listeners={});let c=this._listeners;void 0===c[a]&&(c[a]=[]),-1===c[a].indexOf(b)&&c[a].push(b)}hasEventListener(a,b){if(void 0===this._listeners)return!1;let c=this._listeners;return void 0!==c[a]&&-1!==c[a].indexOf(b)}removeEventListener(a,b){if(void 0===this._listeners)return;let c=this._listeners[a];if(void 0!==c){let a=c.indexOf(b);-1!==a&&c.splice(a,1)}}dispatchEvent(a){if(void 0===this._listeners)return;let b=this._listeners[a.type];if(void 0!==b){a.target=this;let c=b.slice(0);for(let b=0,d=c.length;b<d;b++)c[b].call(this,a);a.target=null}}}var _=Object.defineProperty,aa=(a,b,c)=>{let d;return(d="symbol"!=typeof b?b+"":b)in a?_(a,d,{enumerable:!0,configurable:!0,writable:!0,value:c}):a[d]=c,c};let ab=new l.Wk,ac=new l._m,ad=Math.cos(Math.PI/180*70),ae=(a,b)=>(a%b+b)%b;class af extends ${constructor(a,b){let c,d,e,f,g,h,i,j,k,m;super(),aa(this,"object"),aa(this,"domElement"),aa(this,"enabled",!0),aa(this,"target",new l.cE),aa(this,"minDistance",0),aa(this,"maxDistance",1/0),aa(this,"minZoom",0),aa(this,"maxZoom",1/0),aa(this,"minPolarAngle",0),aa(this,"maxPolarAngle",Math.PI),aa(this,"minAzimuthAngle",-1/0),aa(this,"maxAzimuthAngle",1/0),aa(this,"enableDamping",!1),aa(this,"dampingFactor",.05),aa(this,"enableZoom",!0),aa(this,"zoomSpeed",1),aa(this,"enableRotate",!0),aa(this,"rotateSpeed",1),aa(this,"enablePan",!0),aa(this,"panSpeed",1),aa(this,"screenSpacePanning",!0),aa(this,"keyPanSpeed",7),aa(this,"zoomToCursor",!1),aa(this,"autoRotate",!1),aa(this,"autoRotateSpeed",2),aa(this,"reverseOrbit",!1),aa(this,"reverseHorizontalOrbit",!1),aa(this,"reverseVerticalOrbit",!1),aa(this,"keys",{LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"}),aa(this,"mouseButtons",{LEFT:l.vN.ROTATE,MIDDLE:l.vN.DOLLY,RIGHT:l.vN.PAN}),aa(this,"touches",{ONE:l._l.ROTATE,TWO:l._l.DOLLY_PAN}),aa(this,"target0"),aa(this,"position0"),aa(this,"zoom0"),aa(this,"_domElementKeyEvents",null),aa(this,"getPolarAngle"),aa(this,"getAzimuthalAngle"),aa(this,"setPolarAngle"),aa(this,"setAzimuthalAngle"),aa(this,"getDistance"),aa(this,"getZoomScale"),aa(this,"listenToKeyEvents"),aa(this,"stopListenToKeyEvents"),aa(this,"saveState"),aa(this,"reset"),aa(this,"update"),aa(this,"connect"),aa(this,"dispose"),aa(this,"dollyIn"),aa(this,"dollyOut"),aa(this,"getScale"),aa(this,"setScale"),this.object=a,this.domElement=b,this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this.getPolarAngle=()=>u.phi,this.getAzimuthalAngle=()=>u.theta,this.setPolarAngle=a=>{let b=ae(a,2*Math.PI),c=u.phi;c<0&&(c+=2*Math.PI),b<0&&(b+=2*Math.PI);let d=Math.abs(b-c);2*Math.PI-d<d&&(b<c?b+=2*Math.PI:c+=2*Math.PI),v.phi=b-c,n.update()},this.setAzimuthalAngle=a=>{let b=ae(a,2*Math.PI),c=u.theta;c<0&&(c+=2*Math.PI),b<0&&(b+=2*Math.PI);let d=Math.abs(b-c);2*Math.PI-d<d&&(b<c?b+=2*Math.PI:c+=2*Math.PI),v.theta=b-c,n.update()},this.getDistance=()=>n.object.position.distanceTo(n.target),this.listenToKeyEvents=a=>{a.addEventListener("keydown",ak),this._domElementKeyEvents=a},this.stopListenToKeyEvents=()=>{this._domElementKeyEvents.removeEventListener("keydown",ak),this._domElementKeyEvents=null},this.saveState=()=>{n.target0.copy(n.target),n.position0.copy(n.object.position),n.zoom0=n.object.zoom},this.reset=()=>{n.target.copy(n.target0),n.object.position.copy(n.position0),n.object.zoom=n.zoom0,n.object.updateProjectionMatrix(),n.dispatchEvent(o),n.update(),s=r.NONE},this.update=(c=new l.cE,d=new l.cE(0,1,0),f=(e=new l.as().setFromUnitVectors(a.up,d)).clone().invert(),g=new l.cE,h=new l.as,i=2*Math.PI,function(){let b=n.object.position;e.setFromUnitVectors(a.up,d),f.copy(e).invert(),c.copy(b).sub(n.target),c.applyQuaternion(e),u.setFromVector3(c),n.autoRotate&&s===r.NONE&&N(2*Math.PI/60/60*n.autoRotateSpeed),n.enableDamping?(u.theta+=v.theta*n.dampingFactor,u.phi+=v.phi*n.dampingFactor):(u.theta+=v.theta,u.phi+=v.phi);let j=n.minAzimuthAngle,k=n.maxAzimuthAngle;isFinite(j)&&isFinite(k)&&(j<-Math.PI?j+=i:j>Math.PI&&(j-=i),k<-Math.PI?k+=i:k>Math.PI&&(k-=i),j<=k?u.theta=Math.max(j,Math.min(k,u.theta)):u.theta=u.theta>(j+k)/2?Math.max(j,u.theta):Math.min(k,u.theta)),u.phi=Math.max(n.minPolarAngle,Math.min(n.maxPolarAngle,u.phi)),u.makeSafe(),!0===n.enableDamping?n.target.addScaledVector(x,n.dampingFactor):n.target.add(x),n.zoomToCursor&&J||n.object.isOrthographicCamera?u.radius=U(u.radius):u.radius=U(u.radius*w),c.setFromSpherical(u),c.applyQuaternion(f),b.copy(n.target).add(c),n.object.matrixAutoUpdate||n.object.updateMatrix(),n.object.lookAt(n.target),!0===n.enableDamping?(v.theta*=1-n.dampingFactor,v.phi*=1-n.dampingFactor,x.multiplyScalar(1-n.dampingFactor)):(v.set(0,0,0),x.set(0,0,0));let m=!1;if(n.zoomToCursor&&J){let b=null;if(n.object instanceof l.zm&&n.object.isPerspectiveCamera){let a=c.length();b=U(a*w);let d=a-b;n.object.position.addScaledVector(H,d),n.object.updateMatrixWorld()}else if(n.object.isOrthographicCamera){let a=new l.cE(I.x,I.y,0);a.unproject(n.object),n.object.zoom=Math.max(n.minZoom,Math.min(n.maxZoom,n.object.zoom/w)),n.object.updateProjectionMatrix(),m=!0;let d=new l.cE(I.x,I.y,0);d.unproject(n.object),n.object.position.sub(d).add(a),n.object.updateMatrixWorld(),b=c.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),n.zoomToCursor=!1;null!==b&&(n.screenSpacePanning?n.target.set(0,0,-1).transformDirection(n.object.matrix).multiplyScalar(b).add(n.object.position):(ab.origin.copy(n.object.position),ab.direction.set(0,0,-1).transformDirection(n.object.matrix),Math.abs(n.object.up.dot(ab.direction))<ad?a.lookAt(n.target):(ac.setFromNormalAndCoplanarPoint(n.object.up,n.target),ab.intersectPlane(ac,n.target))))}else n.object instanceof l.Sc&&n.object.isOrthographicCamera&&(m=1!==w)&&(n.object.zoom=Math.max(n.minZoom,Math.min(n.maxZoom,n.object.zoom/w)),n.object.updateProjectionMatrix());return w=1,J=!1,!!(m||g.distanceToSquared(n.object.position)>t||8*(1-h.dot(n.object.quaternion))>t)&&(n.dispatchEvent(o),g.copy(n.object.position),h.copy(n.object.quaternion),m=!1,!0)}),this.connect=a=>{n.domElement=a,n.domElement.style.touchAction="none",n.domElement.addEventListener("contextmenu",al),n.domElement.addEventListener("pointerdown",ag),n.domElement.addEventListener("pointercancel",ai),n.domElement.addEventListener("wheel",aj)},this.dispose=()=>{var a,b,c,d,e,f;n.domElement&&(n.domElement.style.touchAction="auto"),null==(a=n.domElement)||a.removeEventListener("contextmenu",al),null==(b=n.domElement)||b.removeEventListener("pointerdown",ag),null==(c=n.domElement)||c.removeEventListener("pointercancel",ai),null==(d=n.domElement)||d.removeEventListener("wheel",aj),null==(e=n.domElement)||e.ownerDocument.removeEventListener("pointermove",ah),null==(f=n.domElement)||f.ownerDocument.removeEventListener("pointerup",ai),null!==n._domElementKeyEvents&&n._domElementKeyEvents.removeEventListener("keydown",ak)};let n=this,o={type:"change"},p={type:"start"},q={type:"end"},r={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},s=r.NONE,t=1e-6,u=new l.tQ,v=new l.tQ,w=1,x=new l.cE,y=new l.wq,z=new l.wq,A=new l.wq,B=new l.wq,C=new l.wq,D=new l.wq,E=new l.wq,F=new l.wq,G=new l.wq,H=new l.cE,I=new l.wq,J=!1,K=[],L={};function M(){return Math.pow(.95,n.zoomSpeed)}function N(a){n.reverseOrbit||n.reverseHorizontalOrbit?v.theta+=a:v.theta-=a}function O(a){n.reverseOrbit||n.reverseVerticalOrbit?v.phi+=a:v.phi-=a}let P=(j=new l.cE,function(a,b){j.setFromMatrixColumn(b,0),j.multiplyScalar(-a),x.add(j)}),Q=(k=new l.cE,function(a,b){!0===n.screenSpacePanning?k.setFromMatrixColumn(b,1):(k.setFromMatrixColumn(b,0),k.crossVectors(n.object.up,k)),k.multiplyScalar(a),x.add(k)}),R=(m=new l.cE,function(a,b){let c=n.domElement;if(c&&n.object instanceof l.zm&&n.object.isPerspectiveCamera){let d=n.object.position;m.copy(d).sub(n.target);let e=m.length();P(2*a*(e*=Math.tan(n.object.fov/2*Math.PI/180))/c.clientHeight,n.object.matrix),Q(2*b*e/c.clientHeight,n.object.matrix)}else c&&n.object instanceof l.Sc&&n.object.isOrthographicCamera?(P(a*(n.object.right-n.object.left)/n.object.zoom/c.clientWidth,n.object.matrix),Q(b*(n.object.top-n.object.bottom)/n.object.zoom/c.clientHeight,n.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),n.enablePan=!1)});function S(a){n.object instanceof l.zm&&n.object.isPerspectiveCamera||n.object instanceof l.Sc&&n.object.isOrthographicCamera?w=a:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),n.enableZoom=!1)}function T(a){if(!n.zoomToCursor||!n.domElement)return;J=!0;let b=n.domElement.getBoundingClientRect(),c=a.clientX-b.left,d=a.clientY-b.top,e=b.width,f=b.height;I.x=c/e*2-1,I.y=-(d/f*2)+1,H.set(I.x,I.y,1).unproject(n.object).sub(n.object.position).normalize()}function U(a){return Math.max(n.minDistance,Math.min(n.maxDistance,a))}function V(a){y.set(a.clientX,a.clientY)}function W(a){B.set(a.clientX,a.clientY)}function X(){if(1==K.length)y.set(K[0].pageX,K[0].pageY);else{let a=.5*(K[0].pageX+K[1].pageX),b=.5*(K[0].pageY+K[1].pageY);y.set(a,b)}}function Y(){if(1==K.length)B.set(K[0].pageX,K[0].pageY);else{let a=.5*(K[0].pageX+K[1].pageX),b=.5*(K[0].pageY+K[1].pageY);B.set(a,b)}}function Z(){let a=K[0].pageX-K[1].pageX,b=K[0].pageY-K[1].pageY,c=Math.sqrt(a*a+b*b);E.set(0,c)}function $(a){if(1==K.length)z.set(a.pageX,a.pageY);else{let b=an(a),c=.5*(a.pageX+b.x),d=.5*(a.pageY+b.y);z.set(c,d)}A.subVectors(z,y).multiplyScalar(n.rotateSpeed);let b=n.domElement;b&&(N(2*Math.PI*A.x/b.clientHeight),O(2*Math.PI*A.y/b.clientHeight)),y.copy(z)}function _(a){if(1==K.length)C.set(a.pageX,a.pageY);else{let b=an(a),c=.5*(a.pageX+b.x),d=.5*(a.pageY+b.y);C.set(c,d)}D.subVectors(C,B).multiplyScalar(n.panSpeed),R(D.x,D.y),B.copy(C)}function af(a){var b;let c=an(a),d=a.pageX-c.x,e=a.pageY-c.y,f=Math.sqrt(d*d+e*e);F.set(0,f),G.set(0,Math.pow(F.y/E.y,n.zoomSpeed)),b=G.y,S(w/b),E.copy(F)}function ag(a){var b,c,d;!1!==n.enabled&&(0===K.length&&(null==(b=n.domElement)||b.ownerDocument.addEventListener("pointermove",ah),null==(c=n.domElement)||c.ownerDocument.addEventListener("pointerup",ai)),d=a,K.push(d),"touch"===a.pointerType?function(a){switch(am(a),K.length){case 1:switch(n.touches.ONE){case l._l.ROTATE:if(!1===n.enableRotate)return;X(),s=r.TOUCH_ROTATE;break;case l._l.PAN:if(!1===n.enablePan)return;Y(),s=r.TOUCH_PAN;break;default:s=r.NONE}break;case 2:switch(n.touches.TWO){case l._l.DOLLY_PAN:if(!1===n.enableZoom&&!1===n.enablePan)return;n.enableZoom&&Z(),n.enablePan&&Y(),s=r.TOUCH_DOLLY_PAN;break;case l._l.DOLLY_ROTATE:if(!1===n.enableZoom&&!1===n.enableRotate)return;n.enableZoom&&Z(),n.enableRotate&&X(),s=r.TOUCH_DOLLY_ROTATE;break;default:s=r.NONE}break;default:s=r.NONE}s!==r.NONE&&n.dispatchEvent(p)}(a):function(a){let b;switch(a.button){case 0:b=n.mouseButtons.LEFT;break;case 1:b=n.mouseButtons.MIDDLE;break;case 2:b=n.mouseButtons.RIGHT;break;default:b=-1}switch(b){case l.vN.DOLLY:if(!1===n.enableZoom)return;T(a),E.set(a.clientX,a.clientY),s=r.DOLLY;break;case l.vN.ROTATE:if(a.ctrlKey||a.metaKey||a.shiftKey){if(!1===n.enablePan)return;W(a),s=r.PAN}else{if(!1===n.enableRotate)return;V(a),s=r.ROTATE}break;case l.vN.PAN:if(a.ctrlKey||a.metaKey||a.shiftKey){if(!1===n.enableRotate)return;V(a),s=r.ROTATE}else{if(!1===n.enablePan)return;W(a),s=r.PAN}break;default:s=r.NONE}s!==r.NONE&&n.dispatchEvent(p)}(a))}function ah(a){!1!==n.enabled&&("touch"===a.pointerType?function(a){switch(am(a),s){case r.TOUCH_ROTATE:if(!1===n.enableRotate)return;$(a),n.update();break;case r.TOUCH_PAN:if(!1===n.enablePan)return;_(a),n.update();break;case r.TOUCH_DOLLY_PAN:if(!1===n.enableZoom&&!1===n.enablePan)return;n.enableZoom&&af(a),n.enablePan&&_(a),n.update();break;case r.TOUCH_DOLLY_ROTATE:if(!1===n.enableZoom&&!1===n.enableRotate)return;n.enableZoom&&af(a),n.enableRotate&&$(a),n.update();break;default:s=r.NONE}}(a):function(a){if(!1!==n.enabled)switch(s){case r.ROTATE:let b;if(!1===n.enableRotate)return;z.set(a.clientX,a.clientY),A.subVectors(z,y).multiplyScalar(n.rotateSpeed),(b=n.domElement)&&(N(2*Math.PI*A.x/b.clientHeight),O(2*Math.PI*A.y/b.clientHeight)),y.copy(z),n.update();break;case r.DOLLY:var c,d;if(!1===n.enableZoom)return;(F.set(a.clientX,a.clientY),G.subVectors(F,E),G.y>0)?(c=M(),S(w/c)):G.y<0&&(d=M(),S(w*d)),E.copy(F),n.update();break;case r.PAN:if(!1===n.enablePan)return;C.set(a.clientX,a.clientY),D.subVectors(C,B).multiplyScalar(n.panSpeed),R(D.x,D.y),B.copy(C),n.update()}}(a))}function ai(a){var b,c,d;(function(a){delete L[a.pointerId];for(let b=0;b<K.length;b++)if(K[b].pointerId==a.pointerId)return void K.splice(b,1)})(a),0===K.length&&(null==(b=n.domElement)||b.releasePointerCapture(a.pointerId),null==(c=n.domElement)||c.ownerDocument.removeEventListener("pointermove",ah),null==(d=n.domElement)||d.ownerDocument.removeEventListener("pointerup",ai)),n.dispatchEvent(q),s=r.NONE}function aj(a){if(!1!==n.enabled&&!1!==n.enableZoom&&(s===r.NONE||s===r.ROTATE)){var b,c;a.preventDefault(),n.dispatchEvent(p),(T(a),a.deltaY<0)?(b=M(),S(w*b)):a.deltaY>0&&(c=M(),S(w/c)),n.update(),n.dispatchEvent(q)}}function ak(a){if(!1!==n.enabled&&!1!==n.enablePan){let b=!1;switch(a.code){case n.keys.UP:R(0,n.keyPanSpeed),b=!0;break;case n.keys.BOTTOM:R(0,-n.keyPanSpeed),b=!0;break;case n.keys.LEFT:R(n.keyPanSpeed,0),b=!0;break;case n.keys.RIGHT:R(-n.keyPanSpeed,0),b=!0}b&&(a.preventDefault(),n.update())}}function al(a){!1!==n.enabled&&a.preventDefault()}function am(a){let b=L[a.pointerId];void 0===b&&(b=new l.wq,L[a.pointerId]=b),b.set(a.pageX,a.pageY)}function an(a){return L[(a.pointerId===K[0].pointerId?K[1]:K[0]).pointerId]}this.dollyIn=(a=M())=>{S(w*a),n.update()},this.dollyOut=(a=M())=>{S(w/a),n.update()},this.getScale=()=>w,this.setScale=a=>{S(a),n.update()},this.getZoomScale=()=>M(),void 0!==b&&this.connect(b),this.update()}}let ag=j.forwardRef(({makeDefault:a,camera:b,regress:c,domElement:d,enableDamping:e=!0,keyEvents:f=!1,onChange:g,onStart:k,onEnd:l,...n},o)=>{let p=(0,m.f)(a=>a.invalidate),q=(0,m.f)(a=>a.camera),r=(0,m.f)(a=>a.gl),s=(0,m.f)(a=>a.events),t=(0,m.f)(a=>a.setEvents),u=(0,m.f)(a=>a.set),v=(0,m.f)(a=>a.get),w=(0,m.f)(a=>a.performance),x=b||q,y=d||s.connected||r.domElement,z=j.useMemo(()=>new af(x),[x]);return(0,h.f)(()=>{z.enabled&&z.update()},-1),j.useEffect(()=>(f&&z.connect(!0===f?y:f),z.connect(y),()=>void z.dispose()),[f,y,c,z,p]),j.useEffect(()=>{let a=a=>{p(),c&&w.regress(),g&&g(a)},b=a=>{k&&k(a)},d=a=>{l&&l(a)};return z.addEventListener("change",a),z.addEventListener("start",b),z.addEventListener("end",d),()=>{z.removeEventListener("start",b),z.removeEventListener("end",d),z.removeEventListener("change",a)}},[g,k,l,z,p,t]),j.useEffect(()=>{if(a){let a=v().controls;return u({controls:z}),()=>u({controls:a})}},[a,z]),j.createElement("primitive",(0,i.f)({ref:o,object:z,enableDamping:e},n))});var ah=a.i(17608);function ai(){let a=ah.P.length,b={};return ah.P.forEach((c,d)=>{let e=1-d/(a-1)*2,f=Math.sqrt(1-e*e),g=2.39996*d;b[c.id]=new l.cE(Math.cos(g)*f*3.1,3.1*e*.85,Math.sin(g)*f*3.1)}),b}function aj({a,b,hot:c}){let d=(0,j.useRef)(null),e=a.clone().add(b).multiplyScalar(.5).multiplyScalar(1.18),g=(0,j.useMemo)(()=>new l.pN(a,e,b).getPoints(24),[a,b,e]);return(0,h.f)((a,b)=>{d.current&&(d.current.material.dashOffset-=b*(c?1.6:.5))}),(0,f.jsx)(Y,{ref:d,points:g,color:c?"#ffb547":"#ff6b3d",lineWidth:c?2.4:1,dashed:!0,dashSize:.18,gapSize:.1,transparent:!0,opacity:c?1:.38})}function ak({id:a,name:b,p:c,active:d,hover:e,onHover:g,onPick:i}){let k=(0,j.useRef)(null);return(0,h.f)((a,b)=>{let c=d?1.7:e?1.45:1;k.current&&k.current.scale.lerp(new l.cE(c,c,c),Math.min(1,8*b))}),(0,f.jsxs)("group",{position:c,children:[(0,f.jsxs)("mesh",{ref:k,onPointerOver:b=>{b.stopPropagation(),g(a),document.body.style.cursor="pointer"},onPointerOut:()=>{g(null),document.body.style.cursor=""},onClick:b=>{b.stopPropagation(),i(a)},children:[(0,f.jsx)("sphereGeometry",{args:[.17,32,32]}),(0,f.jsx)("meshStandardMaterial",{color:d?"#ffb547":"#ff6b3d",emissive:d?"#ffb547":"#ff6b3d",emissiveIntensity:d||e?1.4:.55,roughness:.3})]}),(0,f.jsx)(w,{center:!0,distanceFactor:9,position:[0,-.36,0],className:`map-label ${d?"on":""}`,zIndexRange:[10,0],children:b})]})}a.s(["default",0,function({active:a,onPick:b}){let c=(0,j.useMemo)(ai,[]),[d,e]=(0,j.useState)(null),[h,i]=(0,j.useState)(!1);(0,j.useEffect)(()=>i(matchMedia("(hover: none)").matches),[]);let k=d??a;return(0,f.jsxs)(g.f,{camera:{position:[0,.6,8.2],fov:48},dpr:[1,1.75],gl:{alpha:!0,antialias:!0},children:[(0,f.jsx)("ambientLight",{intensity:.5}),(0,f.jsx)("pointLight",{position:[5,5,5],intensity:60,color:"#ffb547"}),ah.B.map(([a,b])=>(0,f.jsx)(aj,{a:c[a],b:c[b],hot:a===k||b===k},a+b)),ah.P.map(g=>(0,f.jsx)(ak,{id:g.id,name:g.name,p:c[g.id],active:a===g.id,hover:d===g.id,onHover:e,onPick:b},g.id)),(0,f.jsx)(ag,{enableZoom:!1,enablePan:!1,enableRotate:!h,autoRotate:!d,autoRotateSpeed:.7,rotateSpeed:.6})]})}],52760)},76829,function(a){a.n(a.i(52760))}]);