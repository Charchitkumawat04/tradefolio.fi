import os, re, sys, collections, json

root = sys.argv[1]
src = os.path.join(root, 'src')
files = []
for d, _, fs in os.walk(src):
    for f in fs:
        if f.endswith(('.tsx', '.ts')) and '.test.' not in f:
            files.append(os.path.join(d, f))
files.sort()

def rel(p):
    return os.path.relpath(p, root)

comps = ['Screen', 'Card', 'PressableCard', 'Disclosure', 'IconTile', 'Icon', 'Button', 'Chip', 'Tag', 'LiveDot',
         'Eyebrow', 'Segmented', 'PageHeader', 'SectionHead', 'Row', 'Divider', 'Attribution', 'Notice', 'Skeleton',
         'Gradient', 'AssetMark', 'CoinMark', 'T', 'Text', 'Pressable', 'TouchableOpacity', 'View', 'ScrollView',
         'FlatList', 'ActivityIndicator', 'Alert']
use = {c: collections.Counter() for c in comps}
hexes = collections.Counter(); hex_files = collections.defaultdict(collections.Counter)
rgba = collections.Counter(); rgba_files = collections.defaultdict(int)
fs_lit = collections.Counter(); fs_files = collections.defaultdict(list)
rad_lit = collections.Counter(); rad_files = collections.defaultdict(int)
space_lit = collections.Counter(); space_token = 0; space_files = collections.defaultdict(int)
icons = collections.Counter(); icon_sizes = collections.Counter()
classnames = collections.defaultdict(int)
hit = collections.defaultdict(int)
a11y = collections.Counter()
alerts = []
uppercase = []
vector_icons = []
minh = collections.Counter()

for p in files:
    s = open(p, encoding='utf-8').read()
    r = rel(p)
    for c in comps:
        n = len(re.findall(r'<' + c + r'(?=[\s>/])', s))
        if c == 'Alert':
            n = len(re.findall(r'Alert\.alert\(', s))
        if n:
            use[c][r] += n
    if r.endswith('theme/tokens.ts'):
        continue
    for m in re.findall(r'#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b', s):
        hexes[m.upper()] += 1; hex_files[r][m.upper()] += 1
    for m in re.findall(r'rgba?\([^)]*\)', s):
        rgba[m.replace(' ', '')] += 1; rgba_files[r] += 1
    for m in re.findall(r'fontSize:\s*([0-9.]+)', s):
        fs_lit[m] += 1; fs_files[r].append(m)
    for m in re.findall(r'[bB]order(?:[A-Z][a-zA-Z]*)?Radius:\s*([0-9.]+)', s):
        rad_lit[m] += 1; rad_files[r] += 1
    for m in re.findall(r'(?:padding|margin|gap)(?:[A-Z][a-zA-Z]*)?:\s*(-?[0-9.]+)', s):
        space_lit[m] += 1; space_files[r] += 1
    space_token += len(re.findall(r'space\.(gutter|cardPad|section)', s))
    for m in re.findall(r'(?:name|icon)=(?:\{)?["\']([a-z0-9-]+)["\']', s):
        icons[m] += 1
    for m in re.findall(r'<Icon[^>]*size=\{([0-9.]+)\}', s):
        icon_sizes[m] += 1
    classnames[r] += len(re.findall(r'className=', s))
    hit[r] += len(re.findall(r'hitSlop', s))
    for k in ['accessibilityLabel', 'accessibilityRole', 'accessibilityState', 'accessibilityHint', 'importantForAccessibility', 'allowFontScaling={false}', 'maxFontSizeMultiplier']:
        a11y[k] += s.count(k)
    if 'Alert.alert(' in s:
        alerts.append(r)
    if re.search(r'uppercase|toUpperCase', s):
        uppercase.append(r)
    if 'vector-icons' in s:
        vector_icons.append(r)
    for m in re.findall(r'min(?:Height|Width):\s*([0-9.]+)', s):
        minh[m] += 1

out = {}
out['files'] = len(files)
out['component_use'] = {c: {'uses': sum(v.values()), 'files': len(v)} for c, v in use.items()}
out['raw_text_files'] = dict(use['Text'])
out['touchable_files'] = dict(use['TouchableOpacity'])
out['hex_outside_tokens_total'] = sum(hexes.values())
out['hex_distinct'] = len(hexes)
out['hex_top'] = hexes.most_common(40)
out['hex_by_file'] = sorted(((r, sum(v.values())) for r, v in hex_files.items()), key=lambda x: -x[1])[:25]
out['rgba_total'] = sum(rgba.values()); out['rgba_distinct'] = len(rgba); out['rgba_top'] = rgba.most_common(15)
out['rgba_by_file'] = sorted(rgba_files.items(), key=lambda x: -x[1])[:12]
out['fontSize_literals'] = sorted(fs_lit.items(), key=lambda x: float(x[0]))
out['fontSize_by_file'] = sorted(((r, len(v)) for r, v in fs_files.items()), key=lambda x: -x[1])[:15]
out['radius_literals'] = sorted(rad_lit.items(), key=lambda x: float(x[0]))
out['radius_by_file'] = sorted(rad_files.items(), key=lambda x: -x[1])[:12]
out['space_literal_count'] = sum(space_lit.values()); out['space_distinct'] = sorted(space_lit.items(), key=lambda x: float(x[0]))
out['space_token_uses'] = space_token
out['space_by_file'] = sorted(space_files.items(), key=lambda x: -x[1])[:12]
out['icons'] = sorted(icons.items(), key=lambda x: -x[1])
out['icon_sizes'] = sorted(icon_sizes.items(), key=lambda x: float(x[0]))
out['className_files'] = sorted(((r, n) for r, n in classnames.items() if n), key=lambda x: -x[1])
out['hitSlop_files'] = {r: n for r, n in hit.items() if n}
out['a11y'] = dict(a11y)
out['alert_files'] = alerts
out['uppercase_files'] = uppercase
out['vector_icons_files'] = vector_icons
out['min_sizes'] = sorted(minh.items(), key=lambda x: float(x[0]))
print(json.dumps(out, indent=1))
