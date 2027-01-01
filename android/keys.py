"""Writes Keys.java with the app's own number at Google, from signing/google-client.json (the file Google gives for a client of the kind "TVs and limited input
devices"; kept out of the repository). Without that file the build stops, unless WITHOUT_GOOGLE=1 says that an app without the sync is meant. Google does not count the "secret" of an installed app as a secret:
it is in every copy of the app, and opens nothing without the owner's own sign-in.  python3 keys.py <folder for Keys.java> [test]"""
import json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); f = os.path.join(here, 'signing', 'google-client.json'); out = os.path.join(sys.argv[1], 'app', 'cairn', 'tracker'); c = {}
if sys.argv[2:] == ['test']: c = {'client_id': 'test-id', 'client_secret': 'test-secret'}
elif os.path.exists(f): c = json.load(open(f)); c = c.get('installed') or c.get('web') or c
i, s = c.get('client_id', ''), c.get('client_secret', ''); assert re.fullmatch(r'[\w.-]*', i) and re.fullmatch(r'[\w.-]*', s), 'google-client.json is not as expected'
if not (i and s) and os.environ.get('WITHOUT_GOOGLE') != '1': sys.exit('STOP: there is no android/signing/google-client.json, so this app would have no "Use my Claude tasks". Put the file there, or set WITHOUT_GOOGLE=1 to build without it on purpose.')
os.makedirs(out, exist_ok=True)
open(os.path.join(out, 'Keys.java'), 'w').write('package app.cairn.tracker;\n\n/** Made by keys.py. Not kept in the repository. */\nfinal class Keys {\n    static final String ID = "%s";\n    static final String SECRET = "%s";\n\n    private Keys() {\n    }\n}\n' % (i, s))
print('Google sign-in: ' + ('in this app' if i and s else 'left out, there is no signing/google-client.json'))
