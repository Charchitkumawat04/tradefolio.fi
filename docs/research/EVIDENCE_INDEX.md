# EVIDENCE_INDEX

All times UTC. Raw responses are in git-ignored `data/raw/`; sanitized snippets (few rows, no headers, no key) are in `docs/research/evidence/`. Digests are SHA-256 of the raw response body, also in `docs/research/raw_sha256.json`. The request log (`data/raw/calls.jsonl`: time, path, params, status, ms; no headers) is the call record. Re-run any probe with the command shown (from repo root; needs `.env`).

Non-CoinGecko probes: `python3 scripts/probe/p09_rpc.py` (Solana public RPC, run 2026-12-10T07:06:31Z, no key); docs fetched with curl to a scratchpad (not committed).

| Probe group | Command | First call (UTC) | Covers |
|---|---|---|---|
| p01 | `python3 scripts/probe/p01_key.py before or after` | 2026-12-10T06:57:45Z | /ping, /key |
| p02- | `python3 scripts/probe/p02_explore.py` | 2026-12-10T06:58:03Z | /coins/solana/{market_chart,market_chart/range,ohlc,ohlc/range} granularity probes |
| p02b | `python3 scripts/probe/p02b_depth.py` | 2026-12-10T06:58:53Z | aggregated hourly depth probes (2020-04..2025-06) + 90d cap test |
| p03 | `python3 scripts/probe/p03_agg_full.py` | 2026-12-10T06:59:19Z | full hourly aggregated OHLC (82 calls) + market_chart/range (29 calls) |
| p05 | `python3 scripts/probe/p05_pools.py` | 2026-12-10T07:03:26Z | on-chain token pools, search, top/trending/new pools, token info/price |
| p06 | `python3 scripts/probe/p06_poolinfo.py` | 2026-12-10T07:03:55Z | pool info x4, trades, OHLCV shape, limit=5000 rejection |
| p07 | `python3 scripts/probe/p07_depth.py` | 2026-12-10T07:04:25Z | pool OHLCV existence probes (6 timeframes x 12 dates) |
| p08-orca | `python3 scripts/probe/p08_pool_ohlcv.py Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE orca day:1:10 hour:4:10 hour:1:20 minute:15:60 minute:5:120 minute:1:420` | 2026-12-10T07:06:23Z | Orca SOL/USDC full pagination |
| p08-raydium | `python3 scripts/probe/p08_pool_ohlcv.py 3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv raydium_clmm hour:1:20` | 2026-12-10T07:19:52Z | Raydium CLMM 1h |
| p08-meteora | `python3 scripts/probe/p08_pool_ohlcv.py 5rCf1DM8LjKTw4YqhnoLcngyZYeNnQqztScTogYHAS6 meteora hour:1:20` | 2026-12-10T07:20:04Z | Meteora 1h |
| p11 | `python3 scripts/probe/p11_misc.py` | 2026-12-10T07:20:14Z | token OHLCV, 12h, currency=token, include_empty_intervals, second, aggregated 1m (restricted) |

## Per-response digests

| Raw file | SHA-256 | Sanitized snippet |
|---|---|---|
| p01_key_after.json | `7858199aa253bfd7afd95c81a0bb3df818d554cae9b245ace093dc228c31c7f6` | `docs/research/evidence/p01_key_after.json` |
| p01_key_before.json | `e9d2123b130cde3b8368684a3511247e0b2143251b09cf051ae598a3be7a66d3` | `docs/research/evidence/p01_key_before.json` |
| p01_ping_after.json | `a0be9bb9c87cd8c7f7a24a2263d35df1e9a9255e35e02f1d04666f0a081b5798` | `docs/research/evidence/p01_ping_after.json` |
| p01_ping_before.json | `a0be9bb9c87cd8c7f7a24a2263d35df1e9a9255e35e02f1d04666f0a081b5798` | `docs/research/evidence/p01_ping_before.json` |
| p02_mc_d1.json | `7611d0454d567fec290474c0785f45eb8d7101732ed6516e402c3cdd8d1b48af` | `docs/research/evidence/p02_mc_d1.json` |
| p02_mc_d2m5.json | `8f6a0e1733a5966a9c4cd56c121cc25c7985fc518a76f94bd2fdabe9b96a8cc6` | `docs/research/evidence/p02_mc_d2m5.json` |
| p02_mc_d30.json | `ef7dd27df95f4f2c101f6c7d87e9f6f304b6598f0050ea8a857fe1b6f9ed4c16` | `docs/research/evidence/p02_mc_d30.json` |
| p02_mc_d365.json | `2d897a37d9b1319d8c99c952cab9d48b925abb6c0d858500a7b6c29bb7ab96e3` | `docs/research/evidence/p02_mc_d365.json` |
| p02_mc_d7.json | `3888717d749483a76411b07dafa999e60b836d34100dd38eea5d5bd6d3b9b562` | `docs/research/evidence/p02_mc_d7.json` |
| p02_mc_d90.json | `cbaa80b006323e2b4b3e8d4fb40f84121a249ea6bc9b07fe0f7758ed7619c754` | `docs/research/evidence/p02_mc_d90.json` |
| p02_mc_d90h.json | `cbaa80b006323e2b4b3e8d4fb40f84121a249ea6bc9b07fe0f7758ed7619c754` | `docs/research/evidence/p02_mc_d90h.json` |
| p02_mc_max.json | `ff6ff83b1e5e21fbc7a5ed64ff9fd21295f7b95140fd0fbadb4cd4e5337c3ca1` | `docs/research/evidence/p02_mc_max.json` |
| p02_mcr_5d.json | `87cb49e65acde4a73d930f8ed8a9087004fa256111ecada91bceea49ad33861b` | `docs/research/evidence/p02_mcr_5d.json` |
| p02_mcr_60d.json | `e1350a1df1908562f6623f1dee14f52ac90c71c12a7b9bf2fee39f263440dd5d` | `docs/research/evidence/p02_mcr_60d.json` |
| p02_ohlc_1.json | `38fc7a6df54074604212e21dd20c027b96974f81662c95dc9742fe87ab1f64bd` | `docs/research/evidence/p02_ohlc_1.json` |
| p02_ohlc_30.json | `db81a4a3bfeac5e13c30f419b08a2540fcfb32b2d003edec367ec1e12dc5000a` | `docs/research/evidence/p02_ohlc_30.json` |
| p02_ohlc_30d.json | `c0d30d3a5d5512d1299de269c1f21af68787c68998dab35ef178225c93c1a690` | `docs/research/evidence/p02_ohlc_30d.json` |
| p02_ohlc_30h.json | `7d70e0bf46ffa195a5c909306f41301e01953c3d98914c9461a1f11f78c47d70` | `docs/research/evidence/p02_ohlc_30h.json` |
| p02_ohlc_7.json | `1b5d65a559b26bb5639eec434ca397fc3da770877b09022e2b385b4bae71f9bb` | `docs/research/evidence/p02_ohlc_7.json` |
| p02_ohlc_90.json | `f8669e3ba1827ee4f87ca1a5ecb380d2b50b3c73f517e2fca1610633c924a0ff` | `docs/research/evidence/p02_ohlc_90.json` |
| p02_ohlc_max.json | `50042e7897a7813e7fd9e77a325c11fe03ae71154bcdb250d30a2172ea3d91b8` | `docs/research/evidence/p02_ohlc_max.json` |
| p02_ohlcr_30d.json | `be2ab5d36e5fb16db5293b553b1989d0abf0edc10db6ca07e18e06fc6abdbd86` | `docs/research/evidence/p02_ohlcr_30d.json` |
| p02_ohlcr_30dd.json | `0d4fd3031609305e44df53f9b35a551ebc3821bac1d7ec8842938f31404175c3` | `docs/research/evidence/p02_ohlcr_30dd.json` |
| p02_ohlcr_5d.json | `e2dbf8c6d2a2f0d42dcbbd0d6946af0c38ff29fdeef0d022bf69fa752d4bba4f` | `docs/research/evidence/p02_ohlcr_5d.json` |
| p02b_mcr_h_202010.json | `81e9b779ef3a0439fe13e5f6ecb38cb7942a7204439213584ea7ea2551d658c4` | `docs/research/evidence/p02b_mcr_h_202010.json` |
| p02b_mcr_h_202206.json | `f493bbfa5e5dc5ec3a9a45577e911704ab3bb771aa484ffcf5775d7ec47027c8` | `docs/research/evidence/p02b_mcr_h_202206.json` |
| p02b_mcr_h_202406.json | `e07ad112752960fcf8cca97fc45c0c5cf4c30ddf52fdc1671b40aec2e384f0ce` | `docs/research/evidence/p02b_mcr_h_202406.json` |
| p02b_ohlcr_h_202004.json | `a674a5c12298aa7eb416506efbfeafad5a91fbb59becc63014236b5edf29296e` | `docs/research/evidence/p02b_ohlcr_h_202004.json` |
| p02b_ohlcr_h_202010.json | `6125d6647b9cc8010cf1cc5abe5a2da1bc039c66c5743208b349f848fc34e82c` | `docs/research/evidence/p02b_ohlcr_h_202010.json` |
| p02b_ohlcr_h_202106.json | `1a93abadd8b4088a7becd57e2313e571b3a3dd1c587070d9fa3e5ce717084726` | `docs/research/evidence/p02b_ohlcr_h_202106.json` |
| p02b_ohlcr_h_202206.json | `04ca61179dad92887ca08afd5267f9609d892e1ce3ddf4e9b29970563cf7b64f` | `docs/research/evidence/p02b_ohlcr_h_202206.json` |
| p02b_ohlcr_h_202306.json | `276f006ebc56487994a243ab105e5b94ce2b2eec81e8993a2b17d66390ac224c` | `docs/research/evidence/p02b_ohlcr_h_202306.json` |
| p02b_ohlcr_h_202406.json | `e254e42e2aa6f7d16341cab9ab1fc16b866984767a7f8e4d4e8e040020a9b3b2` | `docs/research/evidence/p02b_ohlcr_h_202406.json` |
| p02b_ohlcr_h_202506.json | `4a23d6498281fd43deb4484590206d1be78b1cbbdef5e626da7f553339beb216` | `docs/research/evidence/p02b_ohlcr_h_202506.json` |
| p02b_ohlcr_h_90d.json | `d14544e41c4d5f0be189a54ecd78847ff3e1e5b994207209a5e9225029d0f355` | `docs/research/evidence/p02b_ohlcr_h_90d.json` |
| p03_agg_mc_1h.json | `7d033051ebc5085934c06e9c85c819b6ddf663870164c8a15d217ca35d0524c7` | `docs/research/evidence/p03_agg_mc_1h.json` |
| p03_agg_ohlc_1h.json | `32b7a506c026abbe6dba5a0836592a3bd0e716a128aaeb880d90a150d7cadfaa` | `docs/research/evidence/p03_agg_ohlc_1h.json` |
| p05_new_pools.json | `6e30b7cbd30dd727abf77ddf7999735875698bbcfd600e94ca1b8ffc3387a4d1` | `docs/research/evidence/p05_new_pools.json` |
| p05_search.json | `66aebaca33b7df259c96781322fa7c669d0ae018c59e30e5147e81ea8dd95f7e` | `docs/research/evidence/p05_search.json` |
| p05_tok_info.json | `747fb04660d79ff96c2d6c8ad867c7866db60d87464651523c39b692f14a4524` | `docs/research/evidence/p05_tok_info.json` |
| p05_tok_pools.json | `41ac839427e74ce3f1c3213c9e2fc736165d0d0a457a2400201494a0dc9ebc36` | `docs/research/evidence/p05_tok_pools.json` |
| p05_tok_pools_p2.json | `85606ad7132b9a16279c5efec604c695b3a979b1f879495d93a1909c7f8357e9` | `docs/research/evidence/p05_tok_pools_p2.json` |
| p05_tok_price.json | `71200434e132829ab646d58306985d31e60581386e3dc0ce563b61214d78d9b1` | `docs/research/evidence/p05_tok_price.json` |
| p05_top_pools.json | `95f56548a7574a580c813cfdccdc3a640595f1f7b06e24ce3bb18a13bff508ff` | `docs/research/evidence/p05_top_pools.json` |
| p05_trending.json | `776014e9e32f6a0480cf76517b3f1bb644d99073df4c8dba234a393c00e65770` | `docs/research/evidence/p05_trending.json` |
| p06_info_meteora.json | `58d4f8b2688981c7be2952492984e37ed73046f01d7fdc519985c230bfe9b974` | `docs/research/evidence/p06_info_meteora.json` |
| p06_info_orca.json | `90a3f978a6b20a82c999940fcdab209fd8eaa3554132a93950e4eca1a14ecc67` | `docs/research/evidence/p06_info_orca.json` |
| p06_info_raydium_clmm.json | `e0bd048fe7463700f649d81c8da3cb262c89dc492acc46ce0823b7d73f534db7` | `docs/research/evidence/p06_info_raydium_clmm.json` |
| p06_info_raydium_v4.json | `834ea0caaa3eb482d794afb38137f68280d2fabeb31b50bfab3a5034f972ebc4` | `docs/research/evidence/p06_info_raydium_v4.json` |
| p06_ohlcv_shape.json | `6c9c432909d2fae70467fb99af66f3da51877fb6db1fd12d84d99dd5dda9563c` | `docs/research/evidence/p06_ohlcv_shape.json` |
| p06_trades_orca.json | `d1b3800804400d8c404772247329ebd11e0d614d2aa750fa0acda247d46da524` | `docs/research/evidence/p06_trades_orca.json` |
| p07_depth.json | `5f8e806cd7e26c0a3e9e1f6e3fa5797bd7a150e89ad088506a046dc10dd0dc15` | `docs/research/evidence/p07_depth.json` |
| p08_meteora_hour1.json | `5e33052a1a32c07c680f41f2fdae524781fbfc21e5bacacb2ade3ed6d8c47349` | `docs/research/evidence/p08_meteora_hour1.json` |
| p08_orca_day1.json | `7f64e1c7472237095e0e06814f6fe7dd7786a8a18c2eab69006a5a67f3f63098` | `docs/research/evidence/p08_orca_day1.json` |
| p08_orca_hour1.json | `d4aaa05722d7308ebebc1861413e0b1a466ce6fca556f69a43351edb6dbac8bb` | `docs/research/evidence/p08_orca_hour1.json` |
| p08_orca_hour4.json | `bf255574dd821e6b9a1e60558b8269a04d69f1d06612eb5cd8ea1bf05cabfb0f` | `docs/research/evidence/p08_orca_hour4.json` |
| p08_orca_minute1.json | `72cf1b575ba0e475eae3ebfbbbba87ac8769cc8c2ced2ab63c28de34e0018f55` | `docs/research/evidence/p08_orca_minute1.json` |
| p08_orca_minute15.json | `53f8c900fdd449c38461b08be666a3640c76100b594a6bbd6435842dcf382569` | `docs/research/evidence/p08_orca_minute15.json` |
| p08_orca_minute5.json | `1d7272e1fa39399800cb709e49cc4651c2da0119726b0807828aba051446cd24` | `docs/research/evidence/p08_orca_minute5.json` |
| p08_raydium_clmm_hour1.json | `8ecdde7e1dc55ff8c4d1512a1df1a4c21a66919ab03dbbc00c85c5e5ec174aeb` | `docs/research/evidence/p08_raydium_clmm_hour1.json` |
| p11_agg_mc_1m.json | `48fcf90a48ea747abbd6dde8b59d10df0d64d7949b071aee2153a5dea7c18dd4` | `docs/research/evidence/p11_agg_mc_1m.json` |
| p11_agg_ohlc_d1_1.json | `15469d1f965fbd652e46ab0cff880b8a5c138e1dca09d3e8a0791290f1976c9d` | `docs/research/evidence/p11_agg_ohlc_d1_1.json` |
| p11_coin_detail_sol_ids.json | `37c0a3de9c8185091395f635386f0a81c4df0894e463fd7203fcce12109a5e5b` | `docs/research/evidence/p11_coin_detail_sol_ids.json` |
| p11_pool_12h.json | `2658461f3868376980bbbaa915594243b9b9dd76f733649ee9ccc3c612ba6453` | `docs/research/evidence/p11_pool_12h.json` |
| p11_pool_1s.json | `b03d5116ccb1985d079591be69f77c601334746a41a67d10edd3257b9f1d7631` | `docs/research/evidence/p11_pool_1s.json` |
| p11_pool_cur_token.json | `d4759dd3dd820cbb60efb572194280c5f1d363083efb32ef6a5fa5c992dcbd5a` | `docs/research/evidence/p11_pool_cur_token.json` |
| p11_pool_include_empty.json | `2a0f0069caa85c55f002e86c9b6382bc63ddb0fa66e6b5ed3aa97ed626c0b37e` | `docs/research/evidence/p11_pool_include_empty.json` |
| p11_pool_second.json | `5337fb82f0cb149dfd07f8572ae83d4e7179ff7f6bed29947365e988bfb4128a` | `docs/research/evidence/p11_pool_second.json` |
| p11_token_ohlcv_1h.json | `eab40103369758f77fe04e30e4b094fc604c488bd9ec215f99193aef5e87fc39` | `docs/research/evidence/p11_token_ohlcv_1h.json` |
| p11_token_ohlcv_1h_old.json | `aff254ba31b806e5c04b811fa6997fa044ed808fedb965aa53d740e170ffea87` | `docs/research/evidence/p11_token_ohlcv_1h_old.json` |
