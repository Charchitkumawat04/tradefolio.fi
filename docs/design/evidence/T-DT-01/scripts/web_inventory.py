import re, sys, collections, json

css = open(sys.argv[1], encoding='utf-8').read()
html = open(sys.argv[2], encoding='utf-8').read()
lines = css.split('\n')

def lineno(pat, limit=6):
    out = []
    for i, l in enumerate(lines, 1):
        if re.search(pat, l):
            out.append(i)
    return out[:limit], len(out)

root = re.search(r':root\s*\{(.*?)\n\}', css, re.S)
tokens = re.findall(r'(--[a-z0-9-]+):\s*([^;]+);', root.group(1)) if root else []
token_names = [t[0] for t in tokens]
body = css.replace(root.group(0), '') if root else css

hexes = collections.Counter(m.lower() for m in re.findall(r'#[0-9a-fA-F]{3,8}\b', body))
rgbas = collections.Counter(re.sub(r'\s+', '', m) for m in re.findall(r'rgba?\([^)]*\)', body))
var_uses = collections.Counter(re.findall(r'var\((--[a-z0-9-]+)', css))
font_shorthand = re.findall(r'font:\s*(\d+)\s+([0-9.]+)px\s*/\s*([0-9.a-z%]+)\s+var\((--f-[a-z]+)', css)
sizes = collections.Counter(float(s[1]) for s in font_shorthand)
for m in re.findall(r'font-size:\s*([0-9.]+)px', css):
    sizes[float(m)] += 1
clamp_sizes = re.findall(r'font(?:-size)?:[^;]*clamp\([^;]*\)', css)
weights = collections.Counter(s[0] for s in font_shorthand)
families = collections.Counter(s[3] for s in font_shorthand)
radii = collections.Counter(re.findall(r'border-radius:\s*([^;]+);', css))
shadows = re.findall(r'box-shadow:\s*([^;]+);', css)
gradients = re.findall(r'(?:linear|radial|conic)-gradient\(', css)
pads = collections.Counter()
for m in re.findall(r'(?:padding|margin|gap)(?:-[a-z]+)?:\s*([^;]+);', css):
    for v in re.findall(r'(-?[0-9.]+)px', m):
        pads[float(v)] += 1

out = {
    'css_lines': len(lines),
    'root_tokens': len(tokens),
    'token_list': tokens,
    'var_uses_total': sum(var_uses.values()),
    'unused_tokens': [t for t in token_names if var_uses[t] == 0],
    'hex_outside_root_total': sum(hexes.values()), 'hex_distinct': len(hexes), 'hex_top': hexes.most_common(25),
    'rgba_total': sum(rgbas.values()), 'rgba_distinct': len(rgbas),
    'font_sizes_px_distinct': sorted(sizes.items()), 'clamp_font_rules': len(clamp_sizes),
    'weights': weights, 'families': families,
    'radius_values': radii.most_common(40), 'radius_distinct': len(radii),
    'box_shadow_rules': len(shadows), 'box_shadow_distinct': len(set(shadows)),
    'gradients': len(gradients),
    'backdrop_filter': lineno(r'backdrop-filter'),
    'rotate': lineno(r'rotate\('),
    'transition_all': lineno(r'transition:\s*all'),
    'animation': lineno(r'animation:|@keyframes'),
    'media_queries': collections.Counter(re.findall(r'@media\s*([^{]+)\{', css)).most_common(20),
    'spacing_px_distinct': len(pads), 'spacing_px': sorted(pads.items()),
    'footer_word': lineno(r'footer-word'),
    'text_wrap': lineno(r'text-wrap'),
    'tabular': lineno(r'tabular-nums'),
    'touch_action': lineno(r'touch-action'),
    'color_scheme': lineno(r'color-scheme'),
    'reduced_motion': lineno(r'prefers-reduced-motion'),
    'html_inline_styles': len(re.findall(r'style="', html)),
    'html_svg_symbols': len(re.findall(r'<symbol ', html)),
    'html_symbol_uses': collections.Counter(re.findall(r'<use href="#(i-[a-z]+)"', html)).most_common(40),
    'html_footer_word': re.findall(r'<[^>]*footer-word[^>]*>[^<]*', html),
    'straight_quotes_in_text': len(re.findall(r">[^<]*'[^<]*<", html)),
    'img_tags': re.findall(r'<img[^>]*src="([^"]+)"[^>]*?(loading="lazy")?', html),
}
print(json.dumps(out, indent=0, default=lambda o: dict(o)))
