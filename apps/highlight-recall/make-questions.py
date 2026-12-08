#!/usr/bin/env python3
"""Turn a Highlight Recall backup (Add questions -> Copy backup) into questions.json for the site.
Personal progress (known/learning status, right/wrong history, your own highlights) is removed.
Usage: ./make-questions.py backup.txt   ->  writes questions.json next to this script."""
import json, sys, os
src = sys.argv[1] if len(sys.argv) > 1 else 'backup.txt'
raw = open(src, encoding='utf-8').read().strip()
data = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
out = []
for q in data.get('qs', []):
    if not (q.get('id') and q.get('text') and q.get('opts')):
        continue
    for k in ('status', 'h', 'on', 'off'):
        q.pop(k, None)
    out.append(q)
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'questions.json')
json.dump({'qs': out}, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'{len(out)} questions -> {dst} ({os.path.getsize(dst)//1024} KB)')
