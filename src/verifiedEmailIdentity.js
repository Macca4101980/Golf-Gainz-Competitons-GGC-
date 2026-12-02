export const normaliseIdentityEmail=value=>String(value||'').trim().toLowerCase();
export const isExistingEmailError=error=>['email_exists','user_already_exists'].includes(error?.code)||/email.*already.*(registered|exists|used)/i.test(error?.message||'');
export const isIdentityNetworkError=error=>/fetch|network|offline|timeout|connection/i.test(String(error?.message||error||''));
export const identityErrorMessage=error=>{
 const message=String(error?.message||error||'');
 if(message.includes('EMAIL_MISMATCH'))return 'This golfer is protected by a different email. Sign in with the email on the invitation, or ask the group admin to update it.';
 if(message.includes('USED_OR_EXPIRED')||message.includes('INVITATION_INVALID'))return 'This signup link has expired or has already been used. Ask the group admin for a new link.';
 if(message.includes('ACCOUNT_MERGED'))return 'This account has been combined with another account. Sign in using the destination email.';
 if(message.includes('VERIFIED_EMAIL_REQUIRED'))return 'Verify your email before claiming a golfer profile.';
 return 'GGC could not confirm your golfer identity. Your existing cards and groups have been retained. Please try again.';
};
export async function verifyAndMergeAccounts({client,verificationClient,email,code,beforeMerge=async()=>{}}){
 const normal=normaliseIdentityEmail(email);
 const {data,error}=await verificationClient.auth.verifyOtp({email:normal,token:String(code||'').trim(),type:'email'});
 if(error)throw error;
 if(!data?.session?.access_token||!data.session.refresh_token)throw Error('Email verification did not create a session.');
 await beforeMerge();
 const response=await client.functions.invoke('ggc-account-merge',{body:{email:normal,targetAccessToken:data.session.access_token}});
 if(response.error)throw Error('The accounts could not be combined. Both accounts and their cards are retained.');
 if(response.data?.error)throw Error(response.data.error);
 if(response.data?.complete){
  const changed=await client.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  if(changed.error)throw Error('Accounts combined. Sign in using '+normal+' to continue.');
 }
 return response.data;
}
