#!/usr/bin/env python3
"""Private-account/payment integration checks. Use a disposable local database and
local SMTP capture; never a merchant's live credentials or a production database."""
import datetime,email,hashlib,json,os,re,unittest,urllib.request,urllib.error,urllib.parse,uuid
from pathlib import Path
BASE=os.getenv('API_BASE','http://localhost:5080');MAIL=Path(os.getenv('TEST_MAIL_FILE','/workspace/work/foody-test-mail.jsonl'));RUN=uuid.uuid4().hex[:8];PW='Private-customer-pass!2026';OWNER='';USERS={}
def call(path,method='GET',body=None,token=None,form=None,headers=None):
 h=dict(headers or {});data=None
 if body is not None:h['Content-Type']='application/json';data=json.dumps(body).encode()
 if form is not None:
  h['Content-Type']='application/x-www-form-urlencoded';data=urllib.parse.urlencode(form).encode()
 if token:h['Authorization']='Bearer '+token
 try:
  with urllib.request.urlopen(urllib.request.Request(BASE+path,data=data,method=method,headers=h),timeout=20) as r:
   raw=r.read();ct=r.headers.get('Content-Type','');return r.status,json.loads(raw) if 'json' in ct else raw.decode(),r.headers
 except urllib.error.HTTPError as e:
  raw=e.read()
  try:body=json.loads(raw)
  except:body=raw.decode()
  return e.code,body,e.headers

def token_for(address,kind):
 for row in reversed(MAIL.read_text().splitlines()):
  m=email.message_from_string(json.loads(row)['message'])
  if address in m.get('To',''):
   body=m.get_payload(decode=True).decode();match=re.search(r'action='+kind+r'&token=([A-Za-z0-9_-]+)',body)
   if match:return match.group(1)
 raise AssertionError('No local verification email captured')
def signup(name):
 address=f'{name}-{RUN}@foody.test'.lower();code,r,_=call('/api/auth/register','POST',{'email':address,'name':name});assert code==200,(code,r)
 t=token_for(address,'verify');code,r,_=call('/api/auth/verify','POST',{'token':t,'password':PW});assert code==200,(code,r)
 code,r,_=call('/api/auth/login','POST',{'email':address,'password':PW,'client':'mobile'});assert code==200,(code,r)
 return {'email':address,'token':r['accessToken'],'id':r['user']['id']}
def order(token,payment='Cash',**kwargs):
 data={'clientRequestId':str(uuid.uuid4()),'name':'Customer','phone':'0771234567','channel':'Takeaway','payment':payment,'items':[{'menuId':'burger','qty':1,'config':{'size':'Small','extras':[],'spice':'Medium'}}]}
 if payment=='Card':data.update(billingFirstName='Customer',billingLastName='Name',billingAddress='1 Test Road',billingCity='Colombo')
 data.update(kwargs);return data,call('/api/orders','POST',data,token)
def cancel(o,t):return call('/api/orders/'+o['id']+'/cancel','POST',{},t)
def md5(v):return hashlib.md5(v.encode()).hexdigest().upper()
def callback(attempt,amount='950.00',code='2',payment_id=None):
 f={'merchant_id':'fixture_merchant','order_id':attempt,'payhere_amount':amount,'payhere_currency':'LKR','status_code':code,'payment_id':payment_id or str(uuid.uuid4().int)[:15]}
 f['md5sig']=md5(f['merchant_id']+attempt+amount+'LKR'+code+md5('fixture_secret'));return f
class ReleaseChecks(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  global OWNER,USERS
  code,r,_=call('/api/auth/login','POST',{'email':'owner@foody.test','password':'Foody-fixture-only!2026','client':'mobile'});assert code==200,(code,r);OWNER=r['accessToken']
  code,r,_=call('/api/admin/settings','PUT',{'latitude':6.9271,'longitude':79.8612,'open':True,'name':'FOODY'},OWNER);assert code==200,(code,r)
  _,state,_=call('/api/admin/state',token=OWNER);today=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=14)).date().isoformat()
  for stock in state['stock']:
   if stock['qty']<20:
    code,r,_=call('/api/admin/stock/'+stock['id']+'/adjust','POST',{'kind':'Receive','qty':50,'expires':stock['expires'] if stock['qty'] else today,'note':'Isolated integration inventory'},OWNER);assert code==200,(code,r)
  USERS={'alice':signup('Alice'),'bob':signup('Bob'),'erase':signup('Erase')}
 def test_01_no_guest_orders_or_admin(self):
  self.assertEqual(order(None)[1][0],401);self.assertEqual(call('/api/admin/state')[0],401);self.assertEqual(call('/api/admin/state',token=USERS['alice']['token'])[0],403)
 def test_02_verified_private_accounts(self):
  for u in USERS.values():
   code,r,_=call('/api/account/me',token=u['token']);self.assertEqual(code,200);self.assertEqual(r['user']['email'],u['email']);self.assertEqual(r['user']['role'],'Customer')
 def test_03_server_total_and_ownership(self):
  a,b=USERS['alice']['token'],USERS['bob']['token'];payload,(code,o,_)=order(a,total=1,unitPrice=1,accountId=USERS['bob']['id']);self.assertEqual(code,200,o);self.assertEqual(o['total'],950)
  self.assertEqual(call('/api/orders/'+o['id'],token=b)[0],404);self.assertEqual(call('/api/orders/'+o['id']+'?token=anything')[0],401)
  self.assertFalse(any(row['id']==o['id'] for row in call('/api/account/orders',token=b)[1]['orders']));self.assertEqual(call('/api/orders','POST',payload,b)[0],409);self.assertEqual(call('/api/orders','POST',payload,a)[1]['id'],o['id']);cancel(o,a)
 def test_04_favorites_and_addresses_private(self):
  a,b=USERS['alice']['token'],USERS['bob']['token'];self.assertEqual(call('/api/account/me','PUT',{'favorites':['burger','pizza']},a)[0],200);self.assertEqual(call('/api/account/me',token=b)[1]['user']['favorites'],[])
  code,address,_=call('/api/account/addresses','POST',{'label':'Home','address':'1 Colombo Road','latitude':6.9271,'longitude':79.8612},a);self.assertEqual(code,200,address)
  self.assertEqual(call('/api/account/addresses/'+address['id'],'DELETE',token=b)[0],404);self.assertFalse(any(row['id']==address['id'] for row in call('/api/account/addresses',token=b)[1]['addresses']));self.assertEqual(call('/api/account/addresses/'+address['id'],'DELETE',token=a)[0],200)
 def test_05_restaurant_delivery_only_within_15km(self):
  t=USERS['alice']['token'];self.assertEqual(order(t,channel='Delivery',address='Kandy',latitude=7.29,longitude=80.63)[1][0],400)
  _,(code,o,_)=order(t,channel='Delivery',address='Colombo test address',latitude=6.9271,longitude=79.8612);self.assertEqual(code,200,o);self.assertEqual(o['deliveryFee'],250);cancel(o,t)
 def test_06_card_checkout_and_signed_callback(self):
  t=USERS['alice']['token'];_,(code,o,_)=order(t,'Card');self.assertEqual(code,200,o);self.assertEqual(o['status'],'AwaitingPayment');self.assertEqual(call('/api/admin/orders/'+o['id']+'/paid','POST',{},OWNER)[0],400)
  code,p,_=call('/api/orders/'+o['id']+'/payment','POST',{'brand':'MASTER'},t);self.assertEqual(code,200,p)
  uri=urllib.parse.urlparse(p['checkoutUrl']);code,html,h=call(uri.path+'?'+uri.query);self.assertEqual(code,200,html);self.assertIn('https://sandbox.payhere.lk/pay/checkout',html);self.assertIn('value="MASTER"',html);self.assertNotIn('fixture_secret',html);self.assertEqual(h['Referrer-Policy'],'origin');self.assertEqual(call(uri.path+'?'+uri.query)[0],410)
  attempt=uri.path.split('/')[-1].replace('-','');bad=callback(attempt);bad['md5sig']='0'*32;self.assertEqual(call('/api/payments/payhere/notify','POST',form=bad)[0],400)
  self.assertEqual(call('/api/payments/payhere/notify','POST',form=callback(attempt,amount='1.00'))[0],400)
  good=callback(attempt);self.assertEqual(call('/api/payments/payhere/notify','POST',form=good)[0],200);self.assertEqual(call('/api/payments/payhere/notify','POST',form=good)[0],200)
  saved=call('/api/orders/'+o['id'],token=t)[1];self.assertEqual(saved['paymentStatus'],'Paid');self.assertEqual(saved['status'],'New');self.assertEqual(call('/api/orders/'+o['id']+'/cancel','POST',{},t)[0],400)
 def test_07_failed_payment_releases_and_late_capture_reviews(self):
  t=USERS['bob']['token'];_,(_,o,_)=order(t,'Card');_,p,_=call('/api/orders/'+o['id']+'/payment','POST',{'brand':'VISA'},t);attempt=urllib.parse.urlparse(p['checkoutUrl']).path.split('/')[-1].replace('-','');f=callback(attempt,code='-2');self.assertEqual(call('/api/payments/payhere/notify','POST',form=f)[0],200);self.assertEqual(call('/api/orders/'+o['id'],token=t)[1]['status'],'Cancelled');f['status_code']='2';f['md5sig']=md5(f['merchant_id']+attempt+f['payhere_amount']+'LKR2'+md5('fixture_secret'));self.assertEqual(call('/api/payments/payhere/notify','POST',form=f)[0],200);saved=call('/api/orders/'+o['id'],token=t)[1];self.assertEqual(saved['paymentStatus'],'PaidReview');self.assertEqual(saved['status'],'PaymentReview')
 def test_08_cookie_csrf_and_origin(self):
  code,r,h=call('/api/auth/login','POST',{'email':'owner@foody.test','password':'Foody-fixture-only!2026','client':'web'});self.assertEqual(code,200,r);cookie=h['Set-Cookie'].split(';',1)[0];self.assertIn('httponly',h['Set-Cookie'].lower());self.assertIsNone(r['accessToken']);self.assertEqual(call('/api/admin/settings','PUT',{'name':'FOODY'},headers={'Cookie':cookie})[0],403)
  self.assertEqual(call('/api/admin/settings','PUT',{'name':'FOODY'},headers={'Cookie':cookie,'X-CSRF-Token':r['csrf']})[0],200);self.assertEqual(call('/api/admin/settings','PUT',{'name':'Bad'},OWNER,headers={'Origin':'https://evil.invalid'})[0],403)
 def test_09_cash_workflow_and_reports(self):
  t=USERS['alice']['token'];_,(_,o,_)=order(t);path='/api/admin/orders/'+o['id'];self.assertEqual(call(path+'/status','POST',{'status':'Completed'},OWNER)[0],400)
  for state in ['Preparing','Ready']:self.assertEqual(call(path+'/status','POST',{'status':state},OWNER)[0],200)
  self.assertEqual(call(path+'/paid','POST',{},OWNER)[0],200);self.assertEqual(call(path+'/status','POST',{'status':'Completed'},OWNER)[0],200)
  day=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=5.5)).date().isoformat()
  for period,value in [('day',day),('month',day[:7]),('year',day[:4])]:
   code,r,_=call('/api/admin/reports?period='+period+'&value='+value,token=OWNER);self.assertEqual(code,200,r);self.assertTrue(any(row['id']==o['id'] for row in r['orders']))
 def test_10_account_deletion_and_re_registration(self):
  u=USERS['erase'];_,(_,o,_)=order(u['token']);self.assertEqual(call('/api/account/me','DELETE',{'password':PW},u['token'])[0],400);cancel(o,u['token']);self.assertEqual(call('/api/account/me','DELETE',{'password':PW},u['token'])[0],200);self.assertEqual(call('/api/account/me',token=u['token'])[0],401)
  _,state,_=call('/api/admin/state',token=OWNER);old=next(row for row in state['orders'] if row['id']==o['id']);self.assertEqual(old['customer'],'Deleted customer');self.assertEqual(old['phone'],'')
 def test_11_reset_revokes_old_sessions_and_tokens(self):
  u=USERS['alice'];code,r,_=call('/api/auth/forgot-password','POST',{'email':u['email']});self.assertEqual(code,200,r);token=token_for(u['email'],'reset');self.assertEqual(call('/api/auth/reset-password','POST',{'token':token,'password':PW})[0],200);self.assertEqual(call('/api/auth/reset-password','POST',{'token':token,'password':PW})[0],400);self.assertEqual(call('/api/account/me',token=u['token'])[0],401)
 def test_12_registration_cannot_choose_owner_or_pre_hijack_password(self):
  address=f'Verify-{RUN}@foody.test'.lower();code,r,_=call('/api/auth/register','POST',{'email':address,'name':'Recipient','password':'Attackers-known-pass!','role':'Owner'});self.assertEqual(code,200,r);token=token_for(address,'verify');self.assertEqual(call('/api/auth/verify','POST',{'token':token,'password':PW})[0],200);self.assertEqual(call('/api/auth/login','POST',{'email':address,'password':'Attackers-known-pass!','client':'mobile'})[0],401);code,r,_=call('/api/auth/login','POST',{'email':address,'password':PW,'client':'mobile'});self.assertEqual(code,200,r);self.assertEqual(r['user']['role'],'Customer')
 def test_13_cash_confirmation_idempotent_and_refund_record_audited(self):
  t=USERS['bob']['token'];_,(_,o,_)=order(t);path='/api/admin/orders/'+o['id'];code,paid,_=call(path+'/paid','POST',{},OWNER);self.assertEqual(code,200,paid);first=paid['paidAt'];code,again,_=call(path+'/paid','POST',{},OWNER);self.assertEqual(code,200);self.assertLess(abs((datetime.datetime.fromisoformat(again['paidAt'].replace('Z','+00:00'))-datetime.datetime.fromisoformat(first.replace('Z','+00:00'))).total_seconds()),0.000002)
  self.assertEqual(call(path+'/refund-record','POST',{'reference':'confirmed-fixture-receipt'},t)[0],403);code,r,_=call(path+'/refund-record','POST',{'reference':'confirmed-fixture-receipt'},OWNER);self.assertEqual(code,200,r);self.assertEqual(r['paymentStatus'],'Refunded');self.assertEqual(r['refund'],950)
 def test_14_delivery_dispatch_workflow(self):
  t=USERS['bob']['token'];_,(code,o,_)=order(t,channel='Delivery',address='1 Colombo Road',latitude=6.9271,longitude=79.8612);self.assertEqual(code,200,o);path='/api/admin/orders/'+o['id']
  for status in ['Preparing','Ready','OutForDelivery']:self.assertEqual(call(path+'/status','POST',{'status':status},OWNER)[0],200)
  self.assertEqual(call(path+'/paid','POST',{},OWNER)[0],200);self.assertEqual(call(path+'/status','POST',{'status':'Completed'},OWNER)[0],200)
if __name__=='__main__':unittest.main(verbosity=2)
