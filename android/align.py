"""Rewrite an APK so every stored (uncompressed) file starts on a 4-byte boundary, as Android expects."""
import sys, zipfile, struct, zlib
src, dst = sys.argv[1], sys.argv[2]
zin = zipfile.ZipFile(src)
with open(dst, 'wb') as raw:
    zout = zipfile.ZipFile(raw, 'w')
    for info in zin.infolist():
        data = zin.read(info.filename)
        zi = zipfile.ZipInfo(info.filename, date_time=(1981, 1, 1, 1, 1, 2))
        zi.external_attr = 0o644 << 16
        zi.create_system = 0
        if info.compress_type == zipfile.ZIP_STORED:
            zi.compress_type = zipfile.ZIP_STORED
            base = raw.tell() + 30 + len(info.filename.encode('utf-8'))
            pad = (4 - (base + 6) % 4) % 4
            zi.extra = struct.pack('<HHH', 0xD935, 2 + pad, 4) + b'\0' * pad
        else:
            zi.compress_type = zipfile.ZIP_DEFLATED
        zout.writestr(zi, data, compresslevel=9)
    zout.close()
print('aligned', dst)
