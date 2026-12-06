#!/usr/bin/env python3
"""Append one managed Hysteria2 inbound. Stdout is only a fixed marker."""
import base64
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import time

JOB_RE = re.compile(r'^[a-f0-9]{32}$')
EMAIL_RE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$')
AUTH_RE = re.compile(r'^[A-Za-z0-9_-]{16,128}$')
NAME_RE = re.compile(r'^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$')
TAG = 'vpncp-hysteria2'


class ApplyError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def marker_for(code):
    return {
        'APPLIED': 'ROUTEQUAY_HYSTERIA_APPLIED',
        'RESTORED': 'ROUTEQUAY_HYSTERIA_RESTORED',
        'REFUSED': 'ROUTEQUAY_HYSTERIA_REFUSED',
        'ROLLBACK_FAILED': 'ROUTEQUAY_HYSTERIA_ROLLBACK_FAILED',
    }.get(code, 'ROUTEQUAY_HYSTERIA_ROLLBACK_FAILED')


def safe_path(value):
    return isinstance(value, str) and value.startswith('/') and 1 <= len(value) <= 240 and '\n' not in value and '\0' not in value


def assert_append_only(baseline, nxt):
    if not isinstance(baseline, dict) or not isinstance(nxt, dict):
        raise ApplyError('REFUSED')
    base_inbounds = baseline.get('inbounds')
    next_inbounds = nxt.get('inbounds')
    if not isinstance(base_inbounds, list) or not isinstance(next_inbounds, list):
        raise ApplyError('REFUSED')
    if len(next_inbounds) != len(base_inbounds) + 1:
        raise ApplyError('REFUSED')
    if next_inbounds[:-1] != base_inbounds:
        raise ApplyError('REFUSED')
    added = next_inbounds[-1]
    if not isinstance(added, dict):
        raise ApplyError('REFUSED')
    if added.get('tag') != TAG or added.get('protocol') != 'hysteria' or added.get('listen') not in (None, '0.0.0.0'):
        raise ApplyError('REFUSED')
    if not isinstance(added.get('port'), int) or isinstance(added.get('port'), bool):
        raise ApplyError('REFUSED')
    settings = added.get('settings')
    stream = added.get('streamSettings')
    if not isinstance(settings, dict) or settings.get('version') != 2 or 'clients' in settings:
        raise ApplyError('REFUSED')
    users = settings.get('users')
    if not isinstance(users, list) or len(users) != 1 or not isinstance(users[0], dict):
        raise ApplyError('REFUSED')
    user = users[0]
    if set(user) - {'auth', 'email'} or not isinstance(user.get('auth'), str) or not AUTH_RE.match(user['auth']):
        raise ApplyError('REFUSED')
    if not isinstance(user.get('email'), str) or not EMAIL_RE.match(user['email']):
        raise ApplyError('REFUSED')
    if not isinstance(stream, dict) or stream.get('network') != 'hysteria' or stream.get('security') != 'tls':
        raise ApplyError('REFUSED')
    hysteria = stream.get('hysteriaSettings')
    tls = stream.get('tlsSettings')
    if not isinstance(hysteria, dict) or hysteria.get('version') != 2 or set(hysteria) - {'version'}:
        raise ApplyError('REFUSED')
    if not isinstance(tls, dict) or not NAME_RE.match(str(tls.get('serverName') or '')) or tls.get('alpn') != ['h3']:
        raise ApplyError('REFUSED')
    certificates = tls.get('certificates')
    if not isinstance(certificates, list) or len(certificates) != 1 or not isinstance(certificates[0], dict):
        raise ApplyError('REFUSED')
    reduced = json.loads(json.dumps(nxt))
    reduced['inbounds'] = reduced['inbounds'][:-1]
    if reduced != baseline:
        raise ApplyError('REFUSED')
    for inbound in base_inbounds:
        if isinstance(inbound, dict) and inbound.get('tag') == TAG:
            raise ApplyError('REFUSED')


def load_json(path):
    with open(path, encoding='utf-8') as source:
        return json.load(source)


def write_bytes(path, data, mode, uid, gid):
    temporary = path + '.routequay-tmp'
    if os.path.lexists(temporary):
        raise ApplyError('ROLLBACK_FAILED')
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    try:
        with os.fdopen(fd, 'wb') as output:
            output.write(data)
        os.chown(temporary, uid, gid)
        os.chmod(temporary, mode)
        os.replace(temporary, path)
    except Exception:
        if os.path.lexists(temporary):
            try:
                os.remove(temporary)
            except OSError:
                pass
        raise ApplyError('ROLLBACK_FAILED')


def write_document(path, document, mode, uid, gid):
    body = json.dumps(document, ensure_ascii=False, separators=(',', ':')).encode('utf-8') + b'\n'
    write_bytes(path, body, mode, uid, gid)


def restore_bytes(path, previous, mode, uid, gid):
    with open(previous, 'rb') as source:
        data = source.read()
    write_bytes(path, data, mode, uid, gid)


def unit_properties():
    result = subprocess.run(
        ['systemctl', 'show', 'xray.service', '--property=LoadState,MainPID,ExecStart'],
        capture_output=True, text=True, timeout=10, check=False)
    if result.returncode != 0:
        raise ApplyError('REFUSED')
    properties = {}
    for line in result.stdout.splitlines():
        if '=' in line:
            key, value = line.split('=', 1)
            properties[key] = value
    return properties


def command_args(properties):
    pid = int(properties.get('MainPID') or '0')
    if pid > 0:
        with open('/proc/%d/cmdline' % pid, 'rb') as source:
            return source.read().decode().rstrip('\0').split('\0')
    match = re.search(r'argv\[\]=(.*?)(?: ;|$)', properties.get('ExecStart', ''))
    return match.group(1).split() if match else []


def discover_config_path(expected):
    properties = unit_properties()
    if properties.get('LoadState') == 'not-found':
        raise ApplyError('REFUSED')
    args = command_args(properties)
    paths = [args[i + 1] for i, arg in enumerate(args[:-1]) if arg in ('-config', '-c')]
    if len(paths) != 1 or any(arg in ('-confdir', '-configdir') for arg in args):
        raise ApplyError('REFUSED')
    found = os.path.realpath(paths[0])
    if found != expected or os.path.islink(expected) or not os.path.isfile(expected):
        raise ApplyError('REFUSED')
    return found


def pem_matches(path, pem):
    try:
        with open(path, 'rb') as source:
            current = source.read()
    except OSError:
        return False
    return current == pem.encode('utf-8')


def apply_payload(payload):
    if not isinstance(payload, dict):
        raise ApplyError('REFUSED')
    job_id = payload.get('jobId')
    port = payload.get('port')
    expected = payload.get('configPath')
    cert_path = payload.get('certificatePath')
    key_path = payload.get('keyPath')
    certificate = payload.get('certificatePem')
    key = payload.get('keyPem')
    if not isinstance(job_id, str) or not JOB_RE.match(job_id):
        raise ApplyError('REFUSED')
    if not isinstance(port, int) or isinstance(port, bool) or port < 1024 or port > 65535:
        raise ApplyError('REFUSED')
    if not safe_path(expected) or not safe_path(cert_path) or not safe_path(key_path):
        raise ApplyError('REFUSED')
    if not isinstance(certificate, str) or '-----BEGIN CERTIFICATE-----' not in certificate:
        raise ApplyError('REFUSED')
    if not isinstance(key, str) or 'PRIVATE KEY-----' not in key:
        raise ApplyError('REFUSED')
    assert_append_only(payload.get('baseline'), payload.get('next'))
    added = payload['next']['inbounds'][-1]
    if added.get('port') != port:
        raise ApplyError('REFUSED')
    local = os.environ.get('ROUTEQUAY_HYSTERIA_LOCAL') == '1'
    if local:
        if os.path.islink(expected) or not os.path.isfile(expected):
            raise ApplyError('REFUSED')
        path = expected
        receipt = payload.get('receiptDir')
        if not safe_path(receipt) or os.path.islink(receipt):
            raise ApplyError('REFUSED')
    else:
        path = discover_config_path(expected)
        receipt = '/var/backups/routequay-hysteria-' + job_id
    try:
        current = load_json(path)
    except (OSError, json.JSONDecodeError):
        raise ApplyError('REFUSED')
    if current == payload.get('next') and pem_matches(cert_path, certificate) and pem_matches(key_path, key):
        return 'APPLIED'
    if current != payload.get('baseline'):
        raise ApplyError('REFUSED')
    if os.path.lexists(receipt):
        raise ApplyError('REFUSED')
    os.makedirs(receipt, mode=0o700)
    os.chmod(receipt, 0o700)
    info = os.stat(path)
    mode = stat.S_IMODE(info.st_mode)
    previous = os.path.join(receipt, 'previous.json')
    shutil.copy2(path, previous)
    os.chmod(previous, 0o600)
    created = []
    try:
        for target, pem, label in ((cert_path, certificate, 'cert'), (key_path, key, 'key')):
            if os.path.lexists(target):
                if os.path.islink(target):
                    raise ApplyError('REFUSED')
                shutil.copy2(target, os.path.join(receipt, label + '.previous'))
            else:
                created.append(target)
            owner = info.st_uid if local else 0
            write_bytes(target, pem.encode('utf-8'), 0o640, owner, info.st_gid)
        if not local:
            staged = os.path.join(receipt, 'next.json')
            write_document(staged, payload.get('next'), 0o600, 0, 0)
            tested = subprocess.run(
                ['xray', 'run', '-test', '-config', staged],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30, check=False)
            if tested.returncode != 0:
                raise ApplyError('RESTORED')
        write_document(path, payload.get('next'), mode, info.st_uid, info.st_gid)
        if local and os.environ.get('ROUTEQUAY_HYSTERIA_RESTART_FAIL') == '1':
            raise ApplyError('RESTORED')
        if local:
            return 'APPLIED'
        restarted = subprocess.run(
            ['systemctl', 'restart', 'xray'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30, check=False)
        ready = False
        if restarted.returncode == 0:
            for _ in range(30):
                active = subprocess.run(['systemctl', 'is-active', '--quiet', 'xray'], check=False).returncode == 0
                listened = subprocess.run(
                    ['ss', '-H', '-lun', 'sport = :%d' % port],
                    capture_output=True, text=True, timeout=10, check=False)
                if active and listened.returncode == 0 and listened.stdout.strip():
                    ready = True
                    break
                time.sleep(1)
        if ready:
            return 'APPLIED'
        raise ApplyError('RESTORED')
    except ApplyError as error:
        try:
            restore_bytes(path, previous, mode, info.st_uid, info.st_gid)
            for target, label in ((cert_path, 'cert'), (key_path, 'key')):
                saved = os.path.join(receipt, label + '.previous')
                if os.path.isfile(saved):
                    owner = info.st_uid if local else 0
                    restore_bytes(target, saved, 0o640, owner, info.st_gid)
                elif target in created and os.path.lexists(target):
                    os.remove(target)
        except Exception:
            raise ApplyError('ROLLBACK_FAILED')
        raise error


def main():
    os.umask(0o077)
    try:
        raw = os.environ.get('ROUTEQUAY_HYSTERIA_PAYLOAD', '')
        payload = json.loads(base64.b64decode(raw))
        code = apply_payload(payload)
        sys.stdout.write(marker_for(code) + '\n')
        return 0 if code == 'APPLIED' else 1
    except ApplyError as error:
        sys.stdout.write(marker_for(error.code) + '\n')
        return 1
    except Exception as error:
        sys.stdout.write(marker_for('ROLLBACK_FAILED') + '\n')
        name = type(error).__name__
        if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,63}', name):
            sys.stderr.write('ROUTEQUAY_HYSTERIA_ERROR %s\n' % name)
        return 1


if __name__ == '__main__':
    sys.exit(main())
