# Desktop captures for Phases 0 and 1

See [performance results](PERFORMANCE_RESULTS.md) for the hardware, comparison decisions and medians. Each row corresponds to one local JSON file under `perf-results/`. All captures used fixture v1, target off and fixed resolution. Each buffer was constant across all drawn frames, with zero scale changes. All times are in milliseconds. First playable is measured from navigation. A dash means unavailable. Renderer counts from the baseline revision are provisional.

Numeric pass covers the single-run timing thresholds only. It does not establish validity, group acceptance or performance on integrated graphics. Paired rows belong to accepted six-run groups. Excluded rows were valid individually but their comparison was interrupted. Invalid rows had a focus or visibility interruption.

| Run | App | Map / scene | Preset | Experiment | Buffer | FPS | p50 / p95 / p99 | >100 ms | Sim / submit / JS | GPU | Calls / triangles | First playable | Numeric pass | Use |
|---|---|---|---|---|---|---:|---|---:|---|---:|---|---:|---|---|
| before-low/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.46 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 548 / 702620 | 2045.90 | Yes | Baseline |
| before-low/breach-02 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.44 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | - | 548 / 702716 | 2022.40 | Yes | Baseline |
| before-low/breach-03 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.48 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | - | 548 / 702608 | 2019.80 | Yes | Baseline |
| before-low/control-01 | d4e4861 | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 274 / 188900 | 1501.20 | Yes | Baseline |
| before-low/control-02 | d4e4861 | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 274 / 188900 | 1490.40 | Yes | Baseline |
| before-low/control-03 | d4e4861 | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 274 / 188900 | 1535.00 | Yes | Baseline |
| before-low/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759704 | 5358.00 | Yes | Baseline |
| before-low/exterior-02 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.20 / 3.40 | - | 674 / 759784 | 2082.60 | Yes | Baseline |
| before-low/exterior-03 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | - | 674 / 759786 | 2032.20 | Yes | Baseline |
| before-low/interior-01 | d4e4861 | martelli / interior | Low | off | 1248x702 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.80 / 3.10 | - | 563 / 688052 | 2066.00 | Yes | Baseline |
| before-low/interior-02 | d4e4861 | martelli / interior | Low | off | 1248x702 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 | - | 563 / 688056 | 2297.60 | Yes | Baseline |
| before-low/interior-03 | d4e4861 | martelli / interior | Low | off | 1248x702 | 159.94 | 6.30 / 6.30 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | - | 563 / 688056 | 2098.90 | Yes | Baseline |
| before-low/rain-01 | d4e4861 | newhaven / rain | Low | off | 1248x702 | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 675 / 759788 | 2033.30 | Yes | Baseline |
| before-low/rain-02 | d4e4861 | newhaven / rain | Low | off | 1248x702 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | - | 675 / 759788 | 2057.70 | Yes | Baseline |
| before-low/rain-03 | d4e4861 | newhaven / rain | Low | off | 1248x702 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 675 / 759788 | 2023.40 | Yes | Baseline |
| before-medium/breach-01 | d4e4861 | newhaven / breach | Medium | off | 1632x918 | 159.50 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 565 / 702733 | 1999.00 | Yes | Baseline |
| before-medium/breach-02 | d4e4861 | newhaven / breach | Medium | off | 1632x918 | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | - | 565 / 702733 | 2028.30 | Yes | Baseline |
| before-medium/breach-03 | d4e4861 | newhaven / breach | Medium | off | 1632x918 | 159.53 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | - | 565 / 702625 | 2002.50 | Yes | Baseline |
| before-medium/control-01 | d4e4861 | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 291 / 188917 | 1463.60 | Yes | Baseline |
| before-medium/control-02 | d4e4861 | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.50 / 1.60 | - | 291 / 188917 | 1476.50 | Yes | Baseline |
| before-medium/control-03 | d4e4861 | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.30 / 1.50 | - | 291 / 188917 | 1457.10 | Yes | Baseline |
| before-medium/exterior-01 | d4e4861 | newhaven / exterior | Medium | off | 1632x918 | 159.81 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.10 / 3.40 | - | 691 / 759805 | 4213.70 | Yes | Baseline |
| before-medium/exterior-02 | d4e4861 | newhaven / exterior | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.10 / 3.30 | - | 691 / 759721 | 2129.50 | Yes | Baseline |
| before-medium/exterior-03 | d4e4861 | newhaven / exterior | Medium | off | 1632x918 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | - | 691 / 759793 | 2013.00 | Yes | Baseline |
| before-medium/interior-01 | d4e4861 | martelli / interior | Medium | off | 1632x918 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | - | 582 / 688909 | 2078.10 | Yes | Baseline |
| before-medium/interior-02 | d4e4861 | martelli / interior | Medium | off | 1632x918 | 85.52 | 6.30 / 6.40 / 250.10 | 114 | 0.00 / 2.70 / 2.90 | - | 571 / 685569 | 2030.60 | No | Invalid |
| before-medium/interior-03 | d4e4861 | martelli / interior | Medium | off | 1632x918 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | - | 581 / 688745 | 2129.90 | Yes | Baseline |
| before-medium/rain-01 | d4e4861 | newhaven / rain | Medium | off | 1632x918 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | - | 692 / 759803 | 2053.00 | Yes | Baseline |
| before-medium/rain-02 | d4e4861 | newhaven / rain | Medium | off | 1632x918 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 692 / 759803 | 2000.40 | Yes | Baseline |
| before-medium/rain-03 | d4e4861 | newhaven / rain | Medium | off | 1632x918 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.10 / 3.30 | - | 692 / 759793 | 2028.50 | Yes | Baseline |
| before-medium-interior-retry/interior-01 | d4e4861 | martelli / interior | Medium | off | 1632x918 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.80 | - | 582 / 688765 | 4378.50 | Yes | Baseline |
| phase1-classify-scale70-01/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.79 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | 6.09 | 691 / 759805 | 4960.90 | Yes | Experiment |
| phase1-classify-scale70-02/exterior-01 | 462170b | newhaven / exterior | Medium | scale70 | 1142x642 | 159.91 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | 4.76 | 691 / 759721 | 4242.50 | Yes | Experiment |
| phase1-classify-scale70-03/exterior-01 | 462170b | newhaven / exterior | Medium | scale70 | 1142x642 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | 6.06 | 691 / 759805 | 4013.80 | Yes | Experiment |
| phase1-classify-scale70-04/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | 6.09 | 691 / 759721 | 4155.50 | Yes | Experiment |
| phase1-classify-scale70-05/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | 6.10 | 691 / 759641 | 3990.50 | Yes | Experiment |
| phase1-classify-scale70-06/exterior-01 | 462170b | newhaven / exterior | Medium | scale70 | 1142x642 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | 6.08 | 691 / 759805 | 4134.40 | Yes | Experiment |
| phase1-classify-shadows-off-01/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | 4.89 | 691 / 759805 | 4052.80 | Yes | Experiment |
| phase1-classify-shadows-off-02/exterior-01 | 462170b | newhaven / exterior | Medium | shadows-off | 1632x918 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.20 / 2.40 | 6.05 | 391 / 404851 | 3874.10 | Yes | Experiment |
| phase1-classify-shadows-off-03/exterior-01 | 462170b | newhaven / exterior | Medium | shadows-off | 1632x918 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.20 / 2.40 | 4.47 | 391 / 404851 | 3582.20 | Yes | Experiment |
| phase1-classify-shadows-off-04/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | 6.10 | 691 / 759721 | 3660.20 | Yes | Experiment |
| phase1-classify-shadows-off-05/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | 6.10 | 691 / 759805 | 4023.70 | Yes | Experiment |
| phase1-classify-shadows-off-06/exterior-01 | 462170b | newhaven / exterior | Medium | shadows-off | 1632x918 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.20 / 2.40 | 6.05 | 391 / 404687 | 3930.90 | Yes | Experiment |
| phase1-high-breach-run3-01/breach-01 | d4e4861 | newhaven / breach | High | off | 1920x1080 | 159.33 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.50 / 3.70 | - | 818 / 1052631 | 4570.90 | Yes | Paired |
| phase1-high-breach-run3-02/breach-01 | 462170b | newhaven / breach | High | off | 1920x1080 | 159.01 | 6.30 / 6.40 / 6.40 | 1 | 0.00 / 3.40 / 3.70 | - | 811 / 1051527 | 4403.70 | Yes | Paired |
| phase1-high-breach-run3-03/breach-01 | 462170b | newhaven / breach | High | off | 1920x1080 | 159.36 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 812 / 1051527 | 4366.30 | Yes | Paired |
| phase1-high-breach-run3-04/breach-01 | d4e4861 | newhaven / breach | High | off | 1920x1080 | 159.38 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.60 | - | 812 / 1051551 | 4508.40 | Yes | Paired |
| phase1-high-breach-run3-05/breach-01 | d4e4861 | newhaven / breach | High | off | 1920x1080 | 159.40 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 812 / 1051551 | 4529.30 | Yes | Paired |
| phase1-high-breach-run3-06/breach-01 | 462170b | newhaven / breach | High | off | 1920x1080 | 159.36 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 818 / 1052631 | 4509.90 | Yes | Paired |
| phase1-high-control-run3-01/control-01 | d4e4861 | courtyard / control | High | off | 1920x1080 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | - | 433 / 294633 | 4010.60 | Yes | Paired |
| phase1-high-control-run3-02/control-01 | 462170b | courtyard / control | High | off | 1920x1080 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.80 | - | 433 / 294633 | 3414.20 | Yes | Paired |
| phase1-high-control-run3-03/control-01 | 462170b | courtyard / control | High | off | 1920x1080 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | - | 433 / 294633 | 3409.50 | Yes | Paired |
| phase1-high-control-run3-04/control-01 | d4e4861 | courtyard / control | High | off | 1920x1080 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | - | 433 / 294633 | 3557.00 | Yes | Paired |
| phase1-high-control-run3-05/control-01 | d4e4861 | courtyard / control | High | off | 1920x1080 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | - | 433 / 294633 | 3435.80 | Yes | Paired |
| phase1-high-control-run3-06/control-01 | 462170b | courtyard / control | High | off | 1920x1080 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | - | 433 / 294633 | 3386.80 | Yes | Paired |
| phase1-high-exterior-run3-01/exterior-01 | d4e4861 | newhaven / exterior | High | off | 1920x1080 | 159.73 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.20 | - | 1052 / 1164451 | 4026.20 | Yes | Paired |
| phase1-high-exterior-run3-02/exterior-01 | 462170b | newhaven / exterior | High | off | 1920x1080 | 159.66 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | - | 1052 / 1164431 | 4390.50 | Yes | Paired |
| phase1-high-exterior-run3-03/exterior-01 | 462170b | newhaven / exterior | High | off | 1920x1080 | 159.74 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | - | 1052 / 1164367 | 4368.60 | Yes | Paired |
| phase1-high-exterior-run3-04/exterior-01 | d4e4861 | newhaven / exterior | High | off | 1920x1080 | 159.76 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.20 | - | 1052 / 1164451 | 4571.00 | Yes | Paired |
| phase1-high-exterior-run3-05/exterior-01 | d4e4861 | newhaven / exterior | High | off | 1920x1080 | 159.78 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | - | 1052 / 1164295 | 4642.60 | Yes | Paired |
| phase1-high-exterior-run3-06/exterior-01 | 462170b | newhaven / exterior | High | off | 1920x1080 | 159.74 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.10 | - | 1052 / 1164451 | 4397.70 | Yes | Paired |
| phase1-high-interior-run3-01/interior-01 | d4e4861 | martelli / interior | High | off | 1920x1080 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 831 / 1040345 | 4645.30 | Yes | Paired |
| phase1-high-interior-run3-02/interior-01 | 462170b | martelli / interior | High | off | 1920x1080 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 832 / 1040337 | 4486.50 | Yes | Paired |
| phase1-high-interior-run3-03/interior-01 | 462170b | martelli / interior | High | off | 1920x1080 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.80 | - | 829 / 1038201 | 4515.40 | Yes | Paired |
| phase1-high-interior-run3-04/interior-01 | d4e4861 | martelli / interior | High | off | 1920x1080 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 831.5 / 1040375 | 4666.00 | Yes | Paired |
| phase1-high-interior-run3-05/interior-01 | d4e4861 | martelli / interior | High | off | 1920x1080 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 831.5 / 1040281 | 4704.70 | Yes | Paired |
| phase1-high-interior-run3-06/interior-01 | 462170b | martelli / interior | High | off | 1920x1080 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | - | 831.5 / 1040281 | 4486.10 | Yes | Paired |
| phase1-high-rain-run3-01/rain-01 | d4e4861 | newhaven / rain | High | off | 1920x1080 | 159.79 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | - | 1053 / 1164451 | 4558.30 | Yes | Paired |
| phase1-high-rain-run3-02/rain-01 | 462170b | newhaven / rain | High | off | 1920x1080 | 159.71 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | - | 1053 / 1164451 | 4381.50 | Yes | Paired |
| phase1-high-rain-run3-03/rain-01 | 462170b | newhaven / rain | High | off | 1920x1080 | 159.71 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.20 | - | 1053 / 1164295 | 4408.40 | Yes | Paired |
| phase1-high-rain-run3-04/rain-01 | d4e4861 | newhaven / rain | High | off | 1920x1080 | 159.64 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.30 | - | 1053 / 1164451 | 4570.90 | Yes | Paired |
| phase1-high-rain-run3-05/rain-01 | d4e4861 | newhaven / rain | High | off | 1920x1080 | 159.64 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.30 | - | 1053 / 1164271 | 4613.60 | Yes | Paired |
| phase1-high-rain-run3-06/rain-01 | 462170b | newhaven / rain | High | off | 1920x1080 | 159.74 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | - | 1053 / 1164397 | 4357.50 | Yes | Paired |
| phase1-low-breach-retry3-01/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.15 | 6.30 / 6.40 / 6.40 | 1 | 0.00 / 2.50 / 2.80 | - | 548 / 702604 | 3748.20 | Yes | Excluded |
| phase1-low-breach-retry3-02/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.70 | - | 548 / 701128 | 3560.30 | Yes | Excluded |
| phase1-low-breach-retry3-03/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 146.48 | 6.30 / 6.40 / 6.50 | 20 | 0.00 / 2.50 / 2.80 | - | 550 / 701236 | 3553.30 | No | Invalid |
| phase1-low-breach-retry3-04/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 547 / 701164 | 3711.70 | Yes | Excluded |
| phase1-low-breach-retry3-05/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 547 / 701164 | 3826.40 | Yes | Excluded |
| phase1-low-breach-retry3-06/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.41 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 548 / 702628 | 3579.80 | Yes | Excluded |
| phase1-low-breach-retry4-01/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 548 / 702628 | 4000.00 | Yes | Paired |
| phase1-low-breach-retry4-02/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.46 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 547 / 701164 | 3747.90 | Yes | Paired |
| phase1-low-breach-retry4-03/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.70 | - | 547 / 701164 | 3572.40 | Yes | Paired |
| phase1-low-breach-retry4-04/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.48 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.40 / 2.70 | - | 548 / 701128 | 3736.30 | Yes | Paired |
| phase1-low-breach-retry4-05/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.38 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 548 / 702628 | 3693.90 | Yes | Paired |
| phase1-low-breach-retry4-06/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.48 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.70 | - | 548 / 701128 | 3650.60 | Yes | Paired |
| phase1-low-breach-run2-01/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 548 / 702628 | 3782.80 | Yes | Excluded |
| phase1-low-breach-run2-02/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | - | 548 / 702628 | 3691.50 | Yes | Excluded |
| phase1-low-breach-run2-03/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 548 / 702628 | 4017.60 | Yes | Excluded |
| phase1-low-breach-run2-04/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 159.46 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.70 | - | 547 / 701164 | 3726.10 | Yes | Excluded |
| phase1-low-breach-run2-05/breach-01 | d4e4861 | newhaven / breach | Low | off | 1248x702 | 4.39 | 250.10 / 256.20 / 256.30 | 239 | 0.00 / 8.30 / 8.40 | - | 548 / 703844 | 3798.10 | No | Invalid |
| phase1-low-breach-run2-06/breach-01 | 462170b | newhaven / breach | Low | off | 1248x702 | 159.40 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 548 / 702628 | 3638.50 | Yes | Excluded |
| phase1-low-control-run3-01/control-01 | d4e4861 | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | - | 274 / 188900 | 3429.60 | Yes | Paired |
| phase1-low-control-run3-02/control-01 | 462170b | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | - | 274 / 188900 | 3234.00 | Yes | Paired |
| phase1-low-control-run3-03/control-01 | 462170b | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 274 / 188900 | 3209.20 | Yes | Paired |
| phase1-low-control-run3-04/control-01 | d4e4861 | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.50 / 1.60 | - | 274 / 188900 | 3338.50 | Yes | Paired |
| phase1-low-control-run3-05/control-01 | d4e4861 | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | - | 274 / 188900 | 3251.60 | Yes | Paired |
| phase1-low-control-run3-06/control-01 | 462170b | courtyard / control | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 274 / 188900 | 3175.00 | Yes | Paired |
| phase1-low-exterior-01/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759788 | 3788.90 | Yes | Excluded |
| phase1-low-exterior-02/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.80 / 3.10 | - | 674 / 759788 | 3668.40 | Yes | Excluded |
| phase1-low-exterior-03/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | - | 674 / 759788 | 3856.30 | Yes | Excluded |
| phase1-low-exterior-04/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759788 | 4037.10 | Yes | Excluded |
| phase1-low-exterior-05/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.91 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759704 | 3877.00 | Yes | Excluded |
| phase1-low-exterior-06/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 4.87 | 250.10 / 256.20 / 256.30 | 238 | 0.00 / 8.70 / 8.80 | - | 688 / 761676 | 3774.30 | No | Invalid |
| phase1-low-exterior-retry1-01/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 135.68 | 6.30 / 6.40 / 6.40 | 37 | 0.00 / 2.90 / 3.10 | - | 675 / 760092 | 3761.30 | No | Invalid |
| phase1-low-exterior-retry1-02/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.91 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759704 | 3810.70 | Yes | Excluded |
| phase1-low-exterior-retry1-03/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.80 / 3.10 | - | 674 / 759788 | 4071.90 | Yes | Excluded |
| phase1-low-exterior-retry1-04/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759788 | 3815.50 | Yes | Excluded |
| phase1-low-exterior-retry1-05/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759692 | 3919.60 | Yes | Excluded |
| phase1-low-exterior-retry1-06/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759756 | 3780.90 | Yes | Excluded |
| phase1-low-exterior-retry2-01/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.80 / 3.10 | - | 674 / 759788 | 3736.10 | Yes | Paired |
| phase1-low-exterior-retry2-02/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759704 | 3824.50 | Yes | Paired |
| phase1-low-exterior-retry2-03/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759704 | 3653.80 | Yes | Paired |
| phase1-low-exterior-retry2-04/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759704 | 3964.60 | Yes | Paired |
| phase1-low-exterior-retry2-05/exterior-01 | d4e4861 | newhaven / exterior | Low | off | 1248x702 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759782 | 3888.30 | Yes | Paired |
| phase1-low-exterior-retry2-06/exterior-01 | 462170b | newhaven / exterior | Low | off | 1248x702 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 674 / 759788 | 3741.30 | Yes | Paired |
| phase1-low-interior-run2-01/interior-01 | d4e4861 | martelli / interior | Low | off | 1248x702 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 563 / 688080 | 3896.80 | Yes | Paired |
| phase1-low-interior-run2-02/interior-01 | 462170b | martelli / interior | Low | off | 1248x702 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 567 / 689816 | 3898.00 | Yes | Paired |
| phase1-low-interior-run2-03/interior-01 | 462170b | martelli / interior | Low | off | 1248x702 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 567 / 689816 | 3884.20 | Yes | Paired |
| phase1-low-interior-run2-04/interior-01 | d4e4861 | martelli / interior | Low | off | 1248x702 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 566 / 689760 | 3845.70 | Yes | Paired |
| phase1-low-interior-run2-05/interior-01 | d4e4861 | martelli / interior | Low | off | 1248x702 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 | - | 565 / 688748 | 3794.60 | Yes | Paired |
| phase1-low-interior-run2-06/interior-01 | 462170b | martelli / interior | Low | off | 1248x702 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 565 / 688748 | 4485.90 | Yes | Paired |
| phase1-low-rain-run3-01/rain-01 | d4e4861 | newhaven / rain | Low | off | 1248x702 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | - | 675 / 759704 | 3960.20 | Yes | Paired |
| phase1-low-rain-run3-02/rain-01 | 462170b | newhaven / rain | Low | off | 1248x702 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | - | 675 / 759788 | 4370.70 | Yes | Paired |
| phase1-low-rain-run3-03/rain-01 | 462170b | newhaven / rain | Low | off | 1248x702 | 159.91 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 675 / 759704 | 4085.50 | Yes | Paired |
| phase1-low-rain-run3-04/rain-01 | d4e4861 | newhaven / rain | Low | off | 1248x702 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 675 / 759788 | 4080.70 | Yes | Paired |
| phase1-low-rain-run3-05/rain-01 | d4e4861 | newhaven / rain | Low | off | 1248x702 | 159.88 | 6.30 / 6.40 / 6.50 | 0 | 0.00 / 2.90 / 3.10 | - | 675 / 759788 | 3992.90 | Yes | Paired |
| phase1-low-rain-run3-06/rain-01 | 462170b | newhaven / rain | Low | off | 1248x702 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | - | 675 / 759788 | 3739.80 | Yes | Paired |
| phase1-medium-breach-01/breach-01 | d4e4861 | newhaven / breach | Medium | off | 1632x918 | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 565 / 702645 | 3990.50 | Yes | Paired |
| phase1-medium-breach-02/breach-01 | 462170b | newhaven / breach | Medium | off | 1632x918 | 159.40 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 565 / 702645 | 3673.30 | Yes | Paired |
| phase1-medium-breach-03/breach-01 | 462170b | newhaven / breach | Medium | off | 1632x918 | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 565 / 702645 | 3817.50 | Yes | Paired |
| phase1-medium-breach-04/breach-01 | d4e4861 | newhaven / breach | Medium | off | 1632x918 | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | - | 565 / 702645 | 3900.60 | Yes | Paired |
| phase1-medium-breach-05/breach-01 | d4e4861 | newhaven / breach | Medium | off | 1632x918 | 159.50 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 565 / 701145 | 3865.70 | Yes | Paired |
| phase1-medium-breach-06/breach-01 | 462170b | newhaven / breach | Medium | off | 1632x918 | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 | - | 564 / 701181 | 3734.00 | Yes | Paired |
| phase1-medium-control-01/control-01 | d4e4861 | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | - | 291 / 188917 | 3552.80 | Yes | Paired |
| phase1-medium-control-02/control-01 | 462170b | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 291 / 188917 | 3217.40 | Yes | Paired |
| phase1-medium-control-03/control-01 | 462170b | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | - | 291 / 188917 | 3210.70 | Yes | Paired |
| phase1-medium-control-04/control-01 | d4e4861 | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | - | 291 / 188917 | 3309.70 | Yes | Paired |
| phase1-medium-control-05/control-01 | d4e4861 | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | - | 291 / 188917 | 3229.70 | Yes | Paired |
| phase1-medium-control-06/control-01 | 462170b | courtyard / control | Medium | off | 1632x918 | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | - | 291 / 188917 | 3178.00 | Yes | Paired |
| phase1-medium-exterior-01/exterior-01 | d4e4861 | newhaven / exterior | Medium | off | 1632x918 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | - | 691 / 759721 | 3939.40 | Yes | Paired |
| phase1-medium-exterior-02/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | - | 691 / 759789 | 4050.00 | Yes | Paired |
| phase1-medium-exterior-03/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 691 / 759805 | 4088.50 | Yes | Paired |
| phase1-medium-exterior-04/exterior-01 | d4e4861 | newhaven / exterior | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 691 / 759805 | 4128.10 | Yes | Paired |
| phase1-medium-exterior-05/exterior-01 | d4e4861 | newhaven / exterior | Medium | off | 1632x918 | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | - | 691 / 759805 | 4137.10 | Yes | Paired |
| phase1-medium-exterior-06/exterior-01 | 462170b | newhaven / exterior | Medium | off | 1632x918 | 159.81 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | - | 691 / 759805 | 4143.10 | Yes | Paired |
| phase1-medium-interior-01/interior-01 | d4e4861 | martelli / interior | Medium | off | 1632x918 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | - | 584 / 689777 | 3909.40 | Yes | Paired |
| phase1-medium-interior-02/interior-01 | 462170b | martelli / interior | Medium | off | 1632x918 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 | - | 583.5 / 689787 | 3847.00 | Yes | Paired |
| phase1-medium-interior-03/interior-01 | 462170b | martelli / interior | Medium | off | 1632x918 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | - | 584 / 689855 | 3822.80 | Yes | Paired |
| phase1-medium-interior-04/interior-01 | d4e4861 | martelli / interior | Medium | off | 1632x918 | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 | - | 584 / 689777 | 4048.00 | Yes | Paired |
| phase1-medium-interior-05/interior-01 | d4e4861 | martelli / interior | Medium | off | 1632x918 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 | - | 584 / 689833 | 4087.00 | Yes | Paired |
| phase1-medium-interior-06/interior-01 | 462170b | martelli / interior | Medium | off | 1632x918 | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 | - | 583 / 689833 | 3797.30 | Yes | Paired |
| phase1-medium-rain-01/rain-01 | d4e4861 | newhaven / rain | Medium | off | 1632x918 | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | - | 692 / 759709 | 3935.60 | Yes | Paired |
| phase1-medium-rain-02/rain-01 | 462170b | newhaven / rain | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 692 / 759805 | 4258.40 | Yes | Paired |
| phase1-medium-rain-03/rain-01 | 462170b | newhaven / rain | Medium | off | 1632x918 | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 692 / 759757 | 3994.40 | Yes | Paired |
| phase1-medium-rain-04/rain-01 | d4e4861 | newhaven / rain | Medium | off | 1632x918 | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 692 / 759805 | 4276.90 | Yes | Paired |
| phase1-medium-rain-05/rain-01 | d4e4861 | newhaven / rain | Medium | off | 1632x918 | 159.91 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 692 / 759721 | 4237.80 | Yes | Paired |
| phase1-medium-rain-06/rain-01 | 462170b | newhaven / rain | Medium | off | 1632x918 | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | - | 692 / 759805 | 4072.90 | Yes | Paired |

## Phase 4 structural visibility

All six records are valid, on revision `9e7f63e`, Medium fixed, New Haven exterior, DPR 1, 1632 x 918 buffer, GPU queries off. The raw files are `perf-results/phase4-structure-exterior-NN/exterior-01.json`. Zero scale changes and zero intervals over 100 ms for all runs. The original and candidate paths had median 689 draw calls in each run. These runs are additional to the Phase 0/1 evidence above; the comparison did not pass the Phase 4 timing gate.

| Run suffix | Mode | FPS | Frame p50 / p95 / p99 (ms) | Submit / JS (ms) | Triangles | Structural median / p95 (ms) | Structural mean (ms) | Loop visits per draw (median) |
|---|---|---:|---|---|---:|---|---:|---:|
| 01 | Original | 159.86 | 6.30 / 6.40 / 6.40 | 3.00 / 3.20 | 751885 | 0.20 / 0.30 | 0.191 | 10961 |
| 02 | Cache | 159.86 | 6.30 / 6.40 / 6.40 | 2.80 / 3.10 | 751885 | 0.00 / 0.10 | 0.051 | 0 |
| 03 | Cache | 159.91 | 6.30 / 6.40 / 6.40 | 2.80 / 3.00 | 751801 | 0.00 / 0.10 | 0.050 | 0 |
| 04 | Original | 159.88 | 6.30 / 6.40 / 6.40 | 2.90 / 3.20 | 751885 | 0.20 / 0.30 | 0.189 | 10961 |
| 05 | Original | 159.86 | 6.30 / 6.40 / 6.40 | 2.90 / 3.10 | 751885 | 0.20 / 0.30 | 0.186 | 10961 |
| 06 | Cache | 159.86 | 6.30 / 6.40 / 6.40 | 2.80 / 3.10 | 751885 | 0.00 / 0.10 | 0.052 | 0 |

Structural mean is the arithmetic mean of recorded per-draw samples within each run (exploratory only). A zero median is limited by browser timing precision, and zero loop visits excludes the still-executed byte scan. See the decision in [performance results](PERFORMANCE_RESULTS.md#desktop-structural-comparison--completed).
