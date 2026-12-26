import pathlib
import subprocess

CODE = {'.js', '.mjs', '.cjs', '.css', '.html', '.php', '.py', '.sh'}
SKIP = (
    'site/assets/three/',
    'site/kort/lib/',
    'studio/public/assets/vendor/',
    'studio/public/assets/map/maplibre-gl',
    'site/pitch/index.html',
)
HASH = {'.py', '.sh'}
SLASH = {'.js', '.mjs', '.cjs', '.css', '.php'}


def files(root: pathlib.Path) -> list:
    def run(*args: str) -> list:
        out = subprocess.run(
            ['git', '-C', str(root), 'ls-files', '-z', *args],
            capture_output=True,
            text=True,
            check=True,
        )
        return out.stdout.split('\0')

    return sorted({f for f in run() + run('--others', '--exclude-standard') if f})


def lines(path: pathlib.Path) -> int:
    count, block = 0, ''
    for raw in path.read_text(encoding='utf-8', errors='replace').split('\n'):
        s = raw.strip()
        if not s:
            continue
        if block:
            if block in s:
                block = ''
            continue
        if path.suffix == '.html' and s.startswith('<!--'):
            block = '' if '-->' in s else '-->'
            continue
        if path.suffix in HASH and s.startswith('#'):
            continue
        if path.suffix in SLASH and s.startswith(('//', '/*')):
            block = '*/' if s.startswith('/*') and '*/' not in s else ''
            continue
        count += 1
    return count


def main() -> None:
    root = pathlib.Path(__file__).resolve().parent.parent
    paths = [
        root / f for f in files(root) if pathlib.Path(f).suffix in CODE and not f.startswith(SKIP)
    ]
    print(f'{sum(lines(p) for p in paths if p.is_file()):,}')


if __name__ == '__main__':
    main()
