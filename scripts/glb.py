import json,struct,io,numpy as np
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,p):
        d=open(p,'rb').read();n=struct.unpack('<I',d[12:16])[0];s.j=json.loads(d[20:20+n]);s.b=d[28+n:]
        N=s.j['nodes'];s.par={c:k for k,x in enumerate(N) for c in x.get('children',[])}
        s.w=[s.world(k) for k in range(len(N))];s.name=[x['name'] for x in N];s.id={x:k for k,x in enumerate(s.name)}
    def world(s,k):
        t=np.zeros(3)
        while k is not None: t=t+np.array(s.j['nodes'][k].get('translation',[0,0,0]));k=s.par.get(k)
        return t
    def acc(s,i):
        a=s.j['accessors'][i];n=NC[a['type']];dt=np.dtype(CT[a['componentType']])
        if 'bufferView' not in a: r=np.zeros((a['count'],n),dt)
        else:
            v=s.j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride',0)
            if st and st!=n*dt.itemsize: r=np.array([np.frombuffer(s.b,dt,n,o+k*st) for k in range(a['count'])])
            else: r=np.frombuffer(s.b,dt,a['count']*n,o).reshape(-1,n).copy()
        if 'sparse' in a:
            sp=a['sparse'];iv=s.j['bufferViews'][sp['indices']['bufferView']];vv=s.j['bufferViews'][sp['values']['bufferView']]
            ix=np.frombuffer(s.b,CT[sp['indices']['componentType']],sp['count'],iv.get('byteOffset',0)+sp['indices'].get('byteOffset',0));r[ix]=np.frombuffer(s.b,dt,sp['count']*n,vv.get('byteOffset',0)+sp['values'].get('byteOffset',0)).reshape(-1,n)
        return r
    def img(s,mat):
        from PIL import Image
        t=s.j['materials'][mat]['pbrMetallicRoughness']['baseColorTexture']['index'];im=s.j['images'][s.j['textures'][t]['source']];v=s.j['bufferViews'][im['bufferView']]
        return Image.open(io.BytesIO(s.b[v.get('byteOffset',0):][:v['byteLength']])).convert('RGBA')
