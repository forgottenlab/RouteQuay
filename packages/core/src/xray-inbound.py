#!/usr/bin/env python3
"""Update one first-install REALITY identity, or only its listen port.

Stdout is only a fixed marker. The document, OpenSSL transcript, and secrets are never printed.
A port change skips the TLS pre-check and must not alter any other field. Restart and rollback
follow the add-client writer: copy the previous file, write, restart, and restore the previous
bytes if xray does not come back.
"""
import base64
import copy
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import time

JOB_RE = re.compile(r'^[a-f0-9]{32}$')
SERVER_NAME_RE = re.compile(r'^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$')
TARGET_RE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9.-]*:(?:[1-9][0-9]{0,4})$')


class ApplyError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def marker_for(code):
    return {
        'APPLIED': 'ROUTEQUAY_INBOUND_APPLIED',
        'RESTORED': 'ROUTEQUAY_INBOUND_RESTORED',
        'REFUSED': 'ROUTEQUAY_INBOUND_REFUSED',
        'UNVERIFIED': 'ROUTEQUAY_INBOUND_UNVERIFIED',
        'H2_UNVERIFIED': 'ROUTEQUAY_INBOUND_H2_UNVERIFIED',
        'ROLLBACK_FAILED': 'ROUTEQUAY_INBOUND_ROLLBACK_FAILED',
    }.get(code, 'ROUTEQUAY_INBOUND_ROLLBACK_FAILED')


def target_port(value):
    if not isinstance(value, str) or not TARGET_RE.match(value):
        return None
    port = int(value.rsplit(':', 1)[1])
    if port < 1 or port > 65535:
        return None
    return port


def port_only_delta(baseline, nxt, inbound_index):
    """Return the new listen port when that is the only difference, else None."""
    if not isinstance(baseline, dict) or not isinstance(nxt, dict):
        return None
    if not isinstance(inbound_index, int) or isinstance(inbound_index, bool):
        return None
    base_inbounds = baseline.get('inbounds')
    next_inbounds = nxt.get('inbounds')
    if not isinstance(base_inbounds, list) or not isinstance(next_inbounds, list):
        return None
    if inbound_index < 0 or inbound_index >= len(base_inbounds) or inbound_index >= len(next_inbounds):
        return None
    base_inbound = base_inbounds[inbound_index]
    next_inbound = next_inbounds[inbound_index]
    if not isinstance(base_inbound, dict) or not isinstance(next_inbound, dict):
        return None
    if base_inbound.get('tag') != 'vpncp-reality' or next_inbound.get('tag') != 'vpncp-reality':
        return None
    old = base_inbound.get('port')
    new = next_inbound.get('port')
    if not isinstance(old, int) or isinstance(old, bool) or not isinstance(new, int) or isinstance(new, bool):
        return None
    if old == new:
        return None
    reduced = copy.deepcopy(nxt)
    reduced['inbounds'][inbound_index]['port'] = old
    if reduced != baseline:
        return None
    return new


def assert_identity_only(baseline, nxt, inbound_index, server_name, reality_target, reality_key):
    if not isinstance(baseline, dict) or not isinstance(nxt, dict):
        raise ApplyError('REFUSED')
    if not isinstance(inbound_index, int) or isinstance(inbound_index, bool):
        raise ApplyError('REFUSED')
    if not isinstance(server_name, str) or not SERVER_NAME_RE.match(server_name):
        raise ApplyError('REFUSED')
    if target_port(reality_target) is None:
        raise ApplyError('REFUSED')
    if reality_key not in ('target', 'dest'):
        raise ApplyError('REFUSED')
    base_inbounds = baseline.get('inbounds')
    next_inbounds = nxt.get('inbounds')
    if not isinstance(base_inbounds, list) or not isinstance(next_inbounds, list):
        raise ApplyError('REFUSED')
    if inbound_index < 0 or inbound_index >= len(base_inbounds) or inbound_index >= len(next_inbounds):
        raise ApplyError('REFUSED')
    reduced = copy.deepcopy(nxt)
    inbound = reduced['inbounds'][inbound_index]
    base_inbound = base_inbounds[inbound_index]
    if not isinstance(inbound, dict) or not isinstance(base_inbound, dict):
        raise ApplyError('REFUSED')
    if inbound.get('tag') != 'vpncp-reality' or base_inbound.get('tag') != 'vpncp-reality':
        raise ApplyError('REFUSED')
    stream = inbound.get('streamSettings')
    base_stream = base_inbound.get('streamSettings')
    if not isinstance(stream, dict) or not isinstance(base_stream, dict):
        raise ApplyError('REFUSED')
    reality = stream.get('realitySettings')
    base_reality = base_stream.get('realitySettings')
    if not isinstance(reality, dict) or not isinstance(base_reality, dict):
        raise ApplyError('REFUSED')
    if reality.get('serverNames') != [server_name]:
        raise ApplyError('REFUSED')
    if reality.get(reality_key) != reality_target:
        raise ApplyError('REFUSED')
    other = 'dest' if reality_key == 'target' else 'target'
    if other in reality or other in base_reality:
        raise ApplyError('REFUSED')
    if reality_key not in base_reality or not isinstance(base_reality.get(reality_key), str):
        raise ApplyError('REFUSED')
    base_names = base_reality.get('serverNames')
    if not isinstance(base_names, list) or len(base_names) != 1:
        raise ApplyError('REFUSED')
    reality['serverNames'] = copy.deepcopy(base_names)
    reality[reality_key] = base_reality[reality_key]
    if reduced != baseline:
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


def discover_binary():
    args = command_args(unit_properties())
    if not args or not os.path.isabs(args[0]) or os.path.islink(args[0]) or not os.path.isfile(args[0]):
        raise ApplyError('REFUSED')
    return args[0]


def service_ready(port):
    active = subprocess.run(['systemctl', 'is-active', '--quiet', 'xray'], check=False).returncode == 0
    if not active:
        return False
    listened = subprocess.run(
        ['ss', '-H', '-ltn', 'sport = :%d' % port],
        capture_output=True, text=True, timeout=10, check=False)
    return listened.returncode == 0 and listened.stdout.strip() != ''


def safe_path(value):
    return isinstance(value, str) and value.startswith('/') and 1 <= len(value) <= 240 and '\n' not in value and '\0' not in value


def acquire_directory_lock(directory):
    import fcntl
    if not safe_path(directory) or os.path.islink(directory):
        raise ApplyError('REFUSED')
    flags = os.O_RDONLY | os.O_DIRECTORY
    if hasattr(os, 'O_CLOEXEC'):
        flags |= os.O_CLOEXEC
    try:
        descriptor = os.open(directory, flags)
    except OSError:
        raise ApplyError('REFUSED')
    try:
        fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        os.close(descriptor)
        raise ApplyError('REFUSED')
    return descriptor


def check_reality_target(server_name, reality_target):
    # Same OpenSSL TLS 1.3, certificate hostname, and ALPN h2 check as xray-install.sh.
    if os.environ.get('ROUTEQUAY_INBOUND_SKIP_TLS') == '1':
        return
    try:
        result = subprocess.run(
            ['openssl', 's_client', '-connect', reality_target, '-servername', server_name,
             '-verify_hostname', server_name, '-verify_return_error', '-tls1_3', '-alpn', 'h2'],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=15, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise ApplyError('UNVERIFIED')
    if result.returncode != 0:
        raise ApplyError('UNVERIFIED')
    output = result.stdout.decode('utf-8', 'replace')
    if 'ALPN protocol: h2' not in output:
        raise ApplyError('H2_UNVERIFIED')


def apply_payload(payload):
    if not isinstance(payload, dict):
        raise ApplyError('REFUSED')
    job_id = payload.get('jobId')
    inbound_index = payload.get('inboundIndex')
    port = payload.get('port')
    expected = payload.get('configPath')
    server_name = payload.get('serverName')
    reality_target = payload.get('realityTarget')
    reality_key = payload.get('realityKey')
    if not isinstance(job_id, str) or not JOB_RE.match(job_id):
        raise ApplyError('REFUSED')
    if not isinstance(port, int) or isinstance(port, bool) or port < 1 or port > 65535:
        raise ApplyError('REFUSED')
    if not safe_path(expected):
        raise ApplyError('REFUSED')
    new_port = port_only_delta(payload.get('baseline'), payload.get('next'), inbound_index)
    if new_port is not None:
        # Same numeric window as clean-host setup --port. The TLS pre-check stays on the identity path.
        if new_port < 1024 or new_port > 65535 or port != new_port:
            raise ApplyError('REFUSED')
        ssh_port = payload.get('sshPort')
        if isinstance(ssh_port, int) and not isinstance(ssh_port, bool) and new_port == ssh_port:
            raise ApplyError('REFUSED')
    else:
        assert_identity_only(payload.get('baseline'), payload.get('next'), inbound_index, server_name, reality_target, reality_key)
    local = os.environ.get('ROUTEQUAY_INBOUND_LOCAL') == '1'
    if local:
        if os.path.islink(expected) or not os.path.isfile(expected):
            raise ApplyError('REFUSED')
        path = expected
        receipt = payload.get('receiptDir')
        if not safe_path(receipt) or os.path.islink(receipt):
            raise ApplyError('REFUSED')
    else:
        path = discover_config_path(expected)
        receipt = '/var/backups/routequay-inbound-' + job_id
        lock = acquire_directory_lock('/var/backups')
        if lock < 0:
            raise ApplyError('REFUSED')
    try:
        current = load_json(path)
    except (OSError, json.JSONDecodeError):
        raise ApplyError('REFUSED')
    if current == payload.get('next'):
        return 'APPLIED'
    if current != payload.get('baseline'):
        raise ApplyError('REFUSED')
    if new_port is None:
        check_reality_target(server_name, reality_target)
    ready_port = new_port if new_port is not None else port
    if os.path.lexists(receipt):
        raise ApplyError('REFUSED')
    os.makedirs(receipt, mode=0o700)
    os.chmod(receipt, 0o700)
    info = os.stat(path)
    mode = stat.S_IMODE(info.st_mode)
    previous = os.path.join(receipt, 'previous.json')
    shutil.copy2(path, previous)
    os.chmod(previous, 0o600)
    if os.environ.get('ROUTEQUAY_INBOUND_TEST_FAIL') == '1':
        raise ApplyError('RESTORED')
    if not local:
        staged = os.path.join(receipt, 'next.json')
        write_document(staged, payload.get('next'), 0o600, 0, 0)
        tested = subprocess.run(
            [discover_binary(), 'run', '-test', '-config', staged],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30, check=False)
        if tested.returncode != 0:
            raise ApplyError('RESTORED')
    write_document(path, payload.get('next'), mode, info.st_uid, info.st_gid)
    if local and os.environ.get('ROUTEQUAY_INBOUND_RESTART_FAIL') == '1':
        restore_bytes(path, previous, mode, info.st_uid, info.st_gid)
        raise ApplyError('RESTORED')
    if local:
        return 'APPLIED'
    restarted = subprocess.run(
        ['systemctl', 'restart', 'xray'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30, check=False)
    ready = False
    if restarted.returncode == 0:
        for _ in range(30):
            if service_ready(ready_port):
                ready = True
                break
            time.sleep(1)
    if ready:
        return 'APPLIED'
    try:
        restore_bytes(path, previous, mode, info.st_uid, info.st_gid)
        subprocess.run(['systemctl', 'restart', 'xray'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30, check=False)
    except ApplyError:
        raise
    except Exception:
        raise ApplyError('ROLLBACK_FAILED')
    raise ApplyError('RESTORED')


def main():
    os.umask(0o077)
    try:
        raw = os.environ.get('ROUTEQUAY_INBOUND_PAYLOAD', '')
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
            sys.stderr.write('ROUTEQUAY_INBOUND_ERROR %s\n' % name)
        return 1


if __name__ == '__main__':
    sys.exit(main())
