"""App Store Connect の状態を読むだけ（書き換えない）。メールアドレスなど個人の情報は表示しない。
環境変数：APP_STORE_CONNECT_ISSUER_ID / APP_STORE_CONNECT_KEY_IDENTIFIER / ASC_KEY_FILE / BUNDLE_ID
"""
import json, os, time, urllib.parse, urllib.request
import jwt

KEY = open(os.environ['ASC_KEY_FILE']).read()
TOKEN = jwt.encode(
    {'iss': os.environ['APP_STORE_CONNECT_ISSUER_ID'], 'iat': int(time.time()), 'exp': int(time.time()) + 600, 'aud': 'appstoreconnect-v1'},
    KEY, algorithm='ES256', headers={'kid': os.environ['APP_STORE_CONNECT_KEY_IDENTIFIER'], 'typ': 'JWT'})

def get(path, **q):
    url = 'https://api.appstoreconnect.apple.com' + path + ('?' + urllib.parse.urlencode(q) if q else '')
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + TOKEN})
    try:
        with urllib.request.urlopen(req) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        print(f'  （{path} を読めない：HTTP {e.code}）')
        return {'data': [], 'included': []}

apps = get('/v1/apps', **{'filter[bundleId]': os.environ['BUNDLE_ID']})['data']
if not apps:
    print('アプリ：見つからない'); raise SystemExit(0)
app = apps[0]
print(f"アプリ：見つかった（名前「{app['attributes']['name']}」）")

b = get('/v1/builds', **{'filter[app]': app['id'], 'sort': '-uploadedDate', 'limit': '5', 'include': 'buildBetaDetail,preReleaseVersion'})
details = {i['id']: i['attributes'] for i in b.get('included', []) if i['type'] == 'buildBetaDetails'}
vers = {i['id']: i['attributes'].get('version') for i in b.get('included', []) if i['type'] == 'preReleaseVersions'}
for x in b['data']:
    a = x['attributes']
    d = details.get((x['relationships'].get('buildBetaDetail', {}).get('data') or {}).get('id'), {})
    v = vers.get((x['relationships'].get('preReleaseVersion', {}).get('data') or {}).get('id'), '?')
    print(f"ビルド {v}（{a.get('version')}）：処理={a.get('processingState')}・暗号化の回答={a.get('usesNonExemptEncryption')}・"
          f"期限切れ={a.get('expired')}・内部テスト={d.get('internalBuildState')}・外部テスト={d.get('externalBuildState')}・アップロード={a.get('uploadedDate')}")
if not b['data']:
    print('ビルド：まだ一覧に無い')

groups = get(f"/v1/apps/{app['id']}/betaGroups")['data']
print(f'テストのグループ：{len(groups)}個')
for g in groups:
    ga = g['attributes']
    testers = get(f"/v1/betaGroups/{g['id']}/betaTesters", limit='200')['data']
    builds = get(f"/v1/betaGroups/{g['id']}/builds", limit='50')['data']
    print(f"  「{ga.get('name')}」：内部={ga.get('isInternalGroup')}・全ビルドを配る={ga.get('hasAccessToAllBuilds')}・テスター {len(testers)}人・入っているビルド {[x['attributes'].get('version') for x in builds]}")
