import sys, zipfile, struct
z = zipfile.ZipFile(sys.argv[1]); bad = 0; n = 0
with open(sys.argv[1], 'rb') as f:
    for i in z.infolist():
        if i.compress_type != 0: continue
        f.seek(i.header_offset); h = f.read(30)
        nl, el = struct.unpack('<HH', h[26:30]); off = i.header_offset + 30 + nl + el; n += 1
        if off % 4: bad += 1; print('MISALIGNED', i.filename, off)
print('stored entries', n, 'misaligned', bad); sys.exit(1 if bad else 0)
