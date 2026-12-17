#!/usr/bin/env python3
"""Local-only snapshot stand-in for the release tests when the Git executable is unavailable."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tarfile

args = sys.argv[1:]
while args and args[0] in ('-C', '-c'):
    option, value = args[:2]
    args = args[2:]
    if option == '-C':
        os.chdir(value)
command, *args = args
root = Path(os.environ['SITE_VCS_FIXTURES']).resolve()
repo = Path.cwd()
meta = repo / '.git'


def fixture(path):
    path = Path(path).resolve()
    if not path.is_relative_to(root) or path == root:
        raise ValueError('Expected a temporary fixture path')
    return path


def files(directory):
    return [p.relative_to(directory) for p in directory.rglob('*') if p.is_file()
            and p.relative_to(directory).parts[0] not in ('.git', '.deploy')
            and p.relative_to(directory).as_posix() not in ('.env', '.env.production', 'ignored.secret')]


def revision(ref):
    ref = ref.removesuffix('^{commit}')
    if ref == 'HEAD':
        return (meta / 'head').read_text()
    if ref == 'origin/main':
        return (origin / 'head').read_text()
    if (origin / ref / 'tree').is_dir():
        return ref
    if len(ref) == 12:
        matches = [p.name for p in origin.glob(ref + '*') if (p / 'tree').is_dir()]
        if len(matches) == 1:
            return matches[0]
    raise ValueError('Unknown revision')


def checkout(ref):
    fixture(repo)
    tree = origin / ref / 'tree'
    if (meta / 'head').exists():
        for name in files(origin / revision('HEAD') / 'tree'):
            if not (tree / name).exists():
                (repo / name).unlink(missing_ok=True)
    shutil.copytree(tree, repo, dirs_exist_ok=True, symlinks=True)
    (meta / 'head').write_text(ref)


if command == 'init':
    fixture(args[-1]).mkdir()
elif command == 'clone':
    origin, repo = map(fixture, args[-2:])
    meta = repo / '.git'
    meta.mkdir(parents=True)
    (meta / 'origin').write_text(str(origin))
    if (origin / 'head').exists():
        checkout((origin / 'head').read_text())
elif command == 'check-ref-format':
    sys.exit(1 if '..' in args[-1] else 0)
else:
    fixture(repo)
    origin = fixture((meta / 'origin').read_text())
    if command == 'commit':
        parent = (meta / 'head').read_text() if (meta / 'head').exists() else ''
        ref = hashlib.sha1((parent + args[-1]).encode()).hexdigest()
        tree = origin / ref / 'tree'
        tree.mkdir(parents=True)
        for name in files(repo):
            (tree / name).parent.mkdir(exist_ok=True, parents=True)
            shutil.copy2(repo / name, tree / name, follow_symlinks=False)
        (tree.parent / 'parent').write_text(parent)
        (meta / 'head').write_text(ref)
    elif command == 'push':
        (origin / 'head').write_text(revision('HEAD'))
    elif command == 'rev-parse':
        if '--show-toplevel' in args:
            print(repo)
        elif '--git-dir' in args:
            print(meta)
        else:
            ref = revision(args[-1])
            print(ref[:12] if '--short=12' in args else ref)
    elif command == 'status':
        tree = origin / revision('HEAD') / 'tree'
        for name in set(files(repo)) | set(files(tree)):
            a, b = repo / name, tree / name
            if not (a.is_file() and b.is_file() and a.read_bytes() == b.read_bytes()):
                print(' M', name)
    elif command == 'ls-tree':
        tree = origin / revision(args[1]) / 'tree'
        for name in args[args.index('--') + 1:]:
            if (tree / name).exists():
                print(name)
    elif command in ('merge', 'reset'):
        checkout(revision('HEAD' if args[-1].startswith('-') else args[-1]))
    elif command == 'merge-base':
        ancestor, ref = map(revision, args[-2:])
        while ref and ref != ancestor:
            ref = (origin / ref / 'parent').read_text()
        sys.exit(0 if ref else 1)
    elif command == 'archive':
        tree = origin / revision(args[0]) / 'tree'
        api = args[2:] == ['server', 'docker-compose.yml']
        with tarfile.open(fileobj=sys.stdout.buffer, mode='w|') as archive:
            for name in files(tree):
                if api and name.parts[0] in ('server', 'docker-compose.yml'):
                    archive.add(tree / name, arcname=str(name))
                elif not api and name.parts[0] != 'server' and not name.name.startswith('.env'):
                    archive.add(tree / name, arcname=str(name))
    elif command not in ('fetch', 'branch', 'add', 'clean'):
        raise ValueError('Unsupported fixture operation: ' + command)
