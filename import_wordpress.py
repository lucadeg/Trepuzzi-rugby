#!/usr/bin/env python3
"""Export public WordPress content to a review queue; never publish automatically."""
import argparse, json, pathlib, urllib.request, urllib.error, urllib.parse, xml.etree.ElementTree as ET, html, re

def clean(x): return html.unescape(re.sub(r'<[^>]+>', ' ', x or '')).strip()
def wxr(path):
    root=ET.parse(path).getroot(); rows=[]
    for item in root.findall('./channel/item'):
        fields={x.tag.split('}')[-1]: x.text for x in item}
        if fields.get('status')!='publish' or fields.get('post_type') not in ('post','page','attachment'):continue
        rows.append({'id':fields.get('post_id'),'type':fields.get('post_type'),'date':fields.get('post_date'),'title':fields.get('title'),'url':fields.get('link'),'media_url':fields.get('attachment_url'),'review_status':'pending'})
    return rows

def rest(base):
    rows=[]
    for kind in ('posts','pages','media'):
        page=1
        while True:
            query=urllib.parse.urlencode({'per_page':100,'page':page,'_fields':'id,date,title,link,source_url','orderby':'id','order':'asc'})
            url=base.rstrip('/')+'/wp-json/wp/v2/'+kind+'?'+query
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'TrepuzziMigration/1.0'}),timeout=30) as f:
                payload=json.load(f);total=int(f.headers.get('X-WP-TotalPages','1'))
            if not isinstance(payload,list):raise ValueError('Unexpected response')
            for x in payload:rows.append({'id':x['id'],'type':kind,'date':x.get('date'),'title':clean(x.get('title',{}).get('rendered','')),'url':x.get('link'),'media_url':x.get('source_url'),'review_status':'pending'})
            if page>=total:break
            page+=1
    return rows

def main():
    ap=argparse.ArgumentParser();g=ap.add_mutually_exclusive_group(required=True);g.add_argument('--wxr',type=pathlib.Path);g.add_argument('--site');ap.add_argument('--output',type=pathlib.Path,required=True);a=ap.parse_args()
    rows=wxr(a.wxr) if a.wxr else rest(a.site)
    if not rows:raise SystemExit('No published records found; no export written.')
    if a.output.exists():raise SystemExit('Output already exists; choose a different filename.')
    with a.output.open('x',encoding='utf-8') as f:json.dump({'source':str(a.wxr or a.site),'status':'pending_editorial_review','records':rows},f,ensure_ascii=False,indent=2)
    print(f'{len(rows)} public records queued for review; no production writes.')
if __name__=='__main__':main()