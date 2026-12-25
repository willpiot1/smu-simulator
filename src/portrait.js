// Landmark coordinates on the packed heads and the two rows of the portrait
// atlas. Object-space mapping follows the skinned head at every mesh detail.
import * as T from 'three';
export function portrait(sx,eth,skin,r) {
  const female=sx==='f';
  const x=[260,261,260,261,261,264][eth+3*Number(female)];
  const y=[193,191,191,201,205,204][eth+3*Number(female)];
  const h=female?[1.534,1.535,1.534]:[1.670,1.671,1.671];
  const exposure=[1.18,.96,.89,1.16,.72][Math.max(0,skin)];
  return {
    uAnchor:{value:new T.Vector4(x+512*eth,y+(female?512:0),h[eth],female?1.474:1.60)},
    uProfile:{value:new T.Vector4(exposure,r('chin')-.5,r('brow')-.5,r('bridge')-.5)},
    uBlink:{value:0}, uGaze:{value:new T.Vector2()}
  };
}

export const shape = `
  // Subtle jaw, cheekbone and nose variations. Apply to the eye shell too.
  if (aPart.x>4.5 && aPart.x<6.5 && position.z<-.036) {
    float tail=smoothstep(.046,.104,-position.z);
    transformed.y+=tail*(position.y-uAnchor.z)*uProfile.y*.57;
    transformed.x+=tail*uProfile.w*.032;
  }
  if ((aPart.x<.5 || abs(aPart.x-4.)<.5) && position.z>.06) {
    float jaw=1.-smoothstep(uAnchor.w,uAnchor.z,position.y);
    float w=smoothstep(.06,.118,position.z)*smoothstep(uAnchor.w-.076,uAnchor.w-.044,position.y);
    transformed.x+=w*position.x*(jaw*uProfile.y*.22+uProfile.z*.075);
    transformed.y+=jaw*w*uProfile.y*.011;
    transformed.z+=w*exp(-pow(abs(position.x)*48.,2.))*uProfile.w*.009;
  }`;

export const portraitColor = `
  if ((P<.5 || P==4.) && vRest.y>uAnchor.w-.067 && vRest.z>.074) {
    float d = uAnchor.z-vRest.y;
    float t = d/(uAnchor.z-uAnchor.w);
    float X = vRest.x*mix(2660.,2780.,uPT);
    float Y = t*(194.+uPT*2.);
    Y=mix(Y,d*2440.,1.-smoothstep(-.016,.0,d));
    float mask=smoothstep(.076,.122,vRest.z+.014*uPT)*
        (1.-smoothstep(148.,196.,abs(X)))*
        smoothstep(-184.,-126.,Y)*(1.-smoothstep(242.,305.,Y));
    vec2 atlas=vec2(1536.,1024.);
    vec2 q=(uAnchor.xy+vec2(X,Y))/atlas;
    // Keep brows and lids anchored to the face while both irises focus.
    vec2 aperture=vec2((abs(X)-86.)/34.,Y/13.5);
    float irisMask=1.-smoothstep(.49,1.12,dot(aperture,aperture));
    vec2 eyeUV=q-uGaze*irisMask/atlas;
    vec3 detail=texture2D(tPortrait,eyeUV).rgb;
    // Eyelids briefly cover the iris. Phase is individual to each walker.
    vec2 lid=vec2((abs(X)-86.)/41.,Y/16.);
    float lidDist=lid.y-.28+.36*lid.x*lid.x;
    float closed=(1.-smoothstep(.82,1.13,abs(lid.x)))*(1.-smoothstep(.72,1.43,abs(lid.y)))*uBlink;
    if(closed>.0) {
      vec3 eyelid=texture2D(tPortrait,q+vec2(0.,.029)).rgb;
      detail=mix(detail,eyelid*(1.-.9*exp(-lidDist*lidDist*28.)),closed);
    }
    float eyes=(1.-smoothstep(.7,1.66,length(lid)))*(1.-uBlink);
    // Preserve the darker limbal ring and a small wet highlight. Filter
    // the highlight away as the whole iris approaches a single pixel.
    float footprint=length(fwidth(vec2(X,Y)));
    vec2 iris=vec2(X-sign(X)*86.,Y)-uGaze;
    vec2 offset=iris-vec2(-5.,-4.);
    float glint=exp(-dot(offset,offset)/8.)*(1.-smoothstep(3.,10.,footprint));
    detail+=vec3(.58,.68,.81)*glint*eyes;
    float nose=exp(-X*X/640.-(Y-74.)*(Y-74.)/3100.);
    pRough=mix(.565-.119*nose,.27,eyes);
    pEye=eyes*mask;
    pFace=mask*(1.-eyes);
    detail*=vec3(1.035,1.01,.979);
    pSkin=1.-eyes;
    c=mix(c,detail*uProfile.x,mask);
    // Short, irregular baby hairs soften the boundary below the hair cards.
    float fringe=abs(X)*.0029;
    float hairline=vRest.y-uAnchor.z-.065+.041*fringe*fringe;
    float strand=sin(vRest.x*1904.+vRest.y*361.+sin(vRest.x*296.));
    float scalp=smoothstep(-.013,.018,hairline+strand*.003)*uCap;
    c=mix(c,uHair*.76,.72*scalp);
  }
`;
