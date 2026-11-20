# For judges

Not installable yet. The installation link and the 5-minute path (plan §24.2) are added once the Forge app is deployed to production and tested on two clean sites.

What you can check today, offline:

```
npm ci
npm test            # 67 tests, including the §20.2 invariants
npm run bench       # dev benchmark
npm run bench:holdout   # frozen holdout + release gate
```

Results: [BENCHMARK.md](BENCHMARK.md).
