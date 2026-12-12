from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
base=Path('../TraceFlow-1.0.0-win-x64')
with ZipFile(str(base)+'.zip','w',ZIP_DEFLATED,compresslevel=2) as z:
 for f in [*base.glob('*'),*(base/'app').glob('*')]:
  if f.is_file():z.write(f,str(f.relative_to(base.parent)))
 for lib in ['prismjs','mingw64-win']:
  for f in (Path('node_modules')/lib).rglob('*'):
   if f.is_file():z.write(f,str(Path(base.name)/'app'/f))
with ZipFile(str(base)+'.zip') as z:
 assert not z.testzip()
 print(len(z.namelist()),'OK')
