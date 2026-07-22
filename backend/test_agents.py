import urllib.request, json

BASE = 'http://localhost:8001'

def post(msg, sid):
    req = urllib.request.Request(
        BASE + '/chat',
        data=json.dumps({'message': msg, 'session_id': sid}).encode(),
        headers={'Content-Type': 'application/json'},
        method='POST'
    )
    return json.loads(urllib.request.urlopen(req, timeout=60).read())

# Test 1: courses -> Alex
d = post('what courses do you offer', 's1')
agent = d.get('agent', 'N/A')
resp = d.get('response', '')[:100].encode('ascii', errors='replace').decode()
print("Test 1 (courses) -> agent=" + agent)
print("  " + resp)
print()

# Test 2: fees -> Simon
d = post('what is the fee for web development', 's2')
agent = d.get('agent', 'N/A')
resp = d.get('response', '')[:100].encode('ascii', errors='replace').decode()
print("Test 2 (fees) -> agent=" + agent)
print("  " + resp)
print()

# Test 3: learning -> Noonu Bro
d = post('explain what is machine learning', 's3')
agent = d.get('agent', 'N/A')
resp = d.get('response', '')[:100].encode('ascii', errors='replace').decode()
print("Test 3 (learning) -> agent=" + agent)
print("  " + resp)
