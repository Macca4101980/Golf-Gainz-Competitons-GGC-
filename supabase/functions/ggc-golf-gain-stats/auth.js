import {createRemoteJWKSet,jwtVerify} from 'jose';

export function partnerVerifier({issuer,audience,jwksUrl,key,now=()=>new Date()}){
 if(!issuer||!audience)throw Error('Partner identity is not configured');
 if(!key){
  const url=new URL(jwksUrl);
  if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('Invalid partner JWKS configuration');
  key=createRemoteJWKSet(url,{timeoutDuration:5000});
 }
 return async token=>{
  const {payload,protectedHeader}=await jwtVerify(token,key,{
   issuer,audience,algorithms:['ES256','RS256'],typ:'at+jwt',
   requiredClaims:['sub','iat','exp','scope'],maxTokenAge:300,currentDate:now(),
  });
  if(typeof protectedHeader.kid!=='string'||!protectedHeader.kid.length||protectedHeader.kid.length>256
   ||typeof payload.sub!=='string'||!payload.sub.length||payload.sub.length>256
   ||typeof payload.scope!=='string'||!payload.scope.split(' ').includes('round_stats:read')
   ||!Number.isInteger(payload.iat)||!Number.isInteger(payload.exp)
   ||payload.exp<=payload.iat||payload.exp-payload.iat>300)throw Error('Invalid partner token claims');
  return {subject:payload.sub};
 };
}
