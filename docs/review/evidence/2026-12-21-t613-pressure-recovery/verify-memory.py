"""Independently check the original Windows matched-idle thresholds and saved session."""

import argparse
import hashlib
import json
import statistics
import sys
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path('scripts/acceptance/layout').resolve()))
from verify_p2_windows_readback import compare_transactions, read, require


BUDGETS = {
    'treePrivateBytes': {'delta': 64 * 2**20, 'perCycle': 4 * 2**20},
    'rootPrivateBytes': {'delta': 16 * 2**20, 'perCycle': 2**20},
    'rootHandles': {'delta': 24, 'perCycle': 2},
    'rootThreads': {'delta': 4, 'perCycle': 0.5},
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify(args):
    run = args.run_dir.resolve()
    report = read(run / 'result.json')
    require(report['schemaVersion'] == 1 and report['functionalPassed'] and not report.get('failure'), 'functional workload failed')
    require(report['buildCommit'] == args.build_commit, 'unexpected product build')
    require(report['binarySha256'] == digest(args.exe), 'wrong production executable')
    require(report['protocol'] == {
        'baselineIdleSeconds': 120, 'warmupCycles': 2, 'measuredCycles': 8, 'requestsPerCycle': 512,
        'idleSeconds': 180, 'finalizedIdleSeconds': 300, 'sampleIntervalSeconds': 15,
        'captureBodies': False, 'workloadPath': 'soak',
    }, 'original workload protocol changed')
    require(report['screeningPolicy'] == {'measuredCycles': 8, 'window': 3, **BUDGETS}, 'original budgets changed')
    require(report['requests'] == 5120 and len(report['cycles']) == 10, 'wrong request/cycle count')
    for number, cycle in enumerate(report['cycles'], 1):
        require(cycle['cycle'] == number and cycle['warmup'] == (number <= 2) and cycle['requests'] == 512, 'invalid cycle metadata')
        stats = cycle['stats']
        before, empty, refilled = (cycle['clear'][key] for key in ('before', 'empty', 'refilled'))
        require(stats['state'] == 'running' and stats['generation'] == number and stats['dropped'] == 0, 'cycle counters unhealthy')
        require(stats['captured'] == stats['persisted'] == 512 and stats['retained'] == 128, 'cycle missed rows')
        require(before['generation'] == number - 1 and before['captured'] == before['persisted'] == (512 if number > 1 else 0), 'invalid pre-Clear sample')
        require(empty['generation'] == refilled['generation'] == number, 'Clear generation mismatch')
        require(empty['captured'] == empty['persisted'] == empty.get('retained', 0) == 0, 'Clear did not empty capture')
        require(refilled['captured'] == refilled['persisted'] == refilled['retained'] == 4, 'Clear did not refill')
        require(all(s['state'] == 'running' and s['dropped'] == 0 for s in (before, empty, refilled)), 'Clear dropped rows or stopped capture')
        require(cycle['settled']['elapsedSeconds'] - cycle['loaded']['elapsedSeconds'] >= 180, 'running idle was shortened')

    baseline = [sample for sample in report['samples'] if sample['label'].startswith('baseline-running-idle')]
    require(baseline[-1]['elapsedSeconds'] - baseline[0]['elapsedSeconds'] >= 115, 'initial idle was shortened')
    points = [cycle['settled'] for cycle in report['cycles'] if not cycle['warmup']]
    identities = [{(p['ordinal'], p['role']) for p in sample['members']} for sample in points]
    same_seven = len(identities[0]) == 7 and all(p == identities[0] for p in identities)
    for sample in points:
        app, = [p for p in sample['members'] if p['role'] == 'app']
        require(sample['treePrivateBytes'] == sum(p['privateBytes'] for p in sample['members']), 'tree sum mismatch')
        require((sample['rootPrivateBytes'], sample['rootHandles'], sample['rootThreads']) == (app['privateBytes'], app['handles'], app['threads']), 'root sample mismatch')

    metrics = {}
    median = statistics.median
    for key, budget in BUDGETS.items():
        values = [sample[key] for sample in points]
        first, last = median(values[:3]), median(values[-3:])
        slope = median([(values[j] - values[i]) / (j - i) for i in range(8) for j in range(i + 1, 8)])
        delta = last - first
        within = delta <= budget['delta'] and slope <= budget['perCycle']
        expected = {'firstMedian': first, 'lastMedian': last, 'delta': delta, 'slopePerCycle': slope, 'budget': budget, 'withinBudget': within}
        require(expected == report['memoryAssessment']['metrics'][key], f'{key} assessment differs')
        metrics[key] = expected
    within_budget = all(metric['withinBudget'] for metric in metrics.values())
    expected_classification = 'BOUNDED_IN_THIS_RUN' if within_budget else 'GROWTH_REQUIRES_DIAGNOSIS'
    require(report['memoryAssessment']['classification'] == expected_classification and report['passed'] is within_budget, 'runner verdict differs')
    role_changes = {}
    for role in sorted({p['role'] for sample in points for p in sample['members']}):
        values = [sum(p['privateBytes'] for p in sample['members'] if p['role'] == role) for sample in points]
        role_changes[role] = median(values[-3:]) - median(values[:3])

    idle = [sample for sample in report['samples'] if sample['label'].startswith('finalized-open-file-idle')]
    final_idle = idle[-1]['elapsedSeconds'] - idle[0]['elapsedSeconds']
    require(final_idle >= 295, 'finalized idle phase was shortened')
    final = report['finalStats']
    require(final['state'] == 'finalized' and final['captured'] == final['persisted'] == 512 and final['dropped'] == 0, 'bad final counters')
    store = Path(read(run / '.private-session.json')['storePath']).resolve()
    require(store.is_relative_to(run / '.archscope-captures'), 'store escaped fixture')
    saved_path = run / 'final.httpsession'
    saved = read(saved_path)
    source = [read(p)['transaction'] for p in sorted((store / 'rolling').glob('*.json'))]
    annotations_path = store / 'annotations.json'
    annotations = read(annotations_path) if annotations_path.exists() else {}
    comparison = compare_transactions(source, saved['transactions'], annotations, saved['selectedId'])
    require(comparison['rows'] == report['savedRows'] == 128, 'retained snapshot size mismatch')
    require(digest(saved_path) == report['savedSessionSha256'], 'saved file hash changed')
    require(saved['selectedId'] == saved['transactions'][0]['id'], 'first selected transaction was not preserved')
    expected_urls = [f'{args.origin}soak?sequence={index}' for index in range(4992, 5120)]
    require([tx['url'] for tx in saved['transactions']] == expected_urls, 'unexpected final retained range')

    return {'schemaVersion': 1, 'arch': args.arch, 'buildCommit': report['buildCommit'], 'seconds': report['elapsedSeconds'],
            'passed': within_budget and same_seven, 'functionalPassed': True, 'classification': expected_classification,
            'sameSevenProcessIdentitiesAtMatchedIdle': same_seven, 'requests': report['requests'], 'cycles': 10,
            'metrics': metrics, 'rolePrivateMedianDeltas': role_changes, 'finalizedIdleSecondsObserved': final_idle,
            'finalIdleRootHandles': idle[-1]['rootHandles'], 'finalIdleRootThreads': idle[-1]['rootThreads'],
            'selectedRequestIndex': 4992, 'savedSessionSha256': digest(saved_path), **comparison}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--arch', choices=['amd64', '386'], required=True)
    parser.add_argument('--run-dir', type=Path, required=True)
    parser.add_argument('--exe', type=Path, required=True)
    parser.add_argument('--build-commit', required=True)
    parser.add_argument('--origin', required=True)
    parser.add_argument('--report', type=Path, required=True)
    args = parser.parse_args()
    origin = urlsplit(args.origin)
    require(origin.scheme == 'http' and origin.hostname == '127.0.0.1' and origin.port and args.origin == f'http://{origin.netloc}/' and not origin.username and not origin.password, 'origin must use the isolated loopback fixture')
    result = verify(args)
    with args.report.open('x', encoding='utf-8', newline='\n') as output:
        output.write(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({key: result[key] for key in ('arch', 'passed', 'classification', 'sameSevenProcessIdentitiesAtMatchedIdle', 'seconds')}))
    sys.exit(0 if result['passed'] else 1)
