with open('style.css', 'r', encoding='utf-8', errors='ignore') as f:
    css = f.read()

print('Length of CSS:', len(css))

import re
# Check root variables
root_match = re.search(r':root\s*\{([^}]+)\}', css)
if root_match:
    print('CSS :root variables (first 500 chars):')
    print(root_match.group(1)[:500])

# Media queries
media_queries = re.findall(r'@media[^{]+', css)
print('\nMedia queries (unique):')
for mq in set(media_queries):
    print(' ', mq.strip())

# Check for dark mode, reduced motion, animations
print('\nDark mode classes/rules:')
for m in re.finditer(r'(?:prefers-color-scheme|dark|theme)', css):
    print(css[max(0, m.start()-40):min(len(css), m.end()+80)])
    print('-'*30)
    break

print('\nReduced motion:')
for m in re.finditer(r'prefers-reduced-motion', css):
    print(css[max(0, m.start()-20):min(len(css), m.end()+120)])
    print('-'*30)
