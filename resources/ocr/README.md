# Bundled local OCR models — PP-OCRv6 small

Miyo's default Japanese OCR engine is a local PP-OCRv6 (small) detection + recognition
pipeline running through ONNX Runtime in the main process. No image leaves the PC and
no Windows OCR language pack is required for it. Windows OCR remains as an automatic
fallback.

## Files

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `PP-OCRv6_det_small.onnx` | 9,929,594 | `090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f` |
| `PP-OCRv6_rec_small.onnx` | 21,234,383 | `6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884` |
| `ppocrv6_dict.txt` | 74,947 | `b5f2bfe2bdd9448429e3e82b51c789775d9b42f2403d082b00662eb77e401c5d` |

The recognition dictionary is UTF-8 with one character per line (blank and space are
added by the decoder, matching PP-OCR's CTC convention).

## Provenance and licence

- Models: PP-OCRv6 small detection and recognition, exported to ONNX and distributed by
  the [RapidOCR](https://github.com/RapidAI/RapidOCR) project in its `v3.10.0` ModelScope
  release. Upstream models are from [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR).
  - Detection: `https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv6/det/PP-OCRv6_det_small.onnx`
  - Recognition: `https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv6/rec/PP-OCRv6_rec_small.onnx`
  - Dictionary: `https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/paddle/PP-OCRv6/rec/PP-OCRv6_rec_small/ppocrv6_dict.txt`
- Licence: Apache License 2.0 for PaddleOCR, RapidOCR and these model exports. See
  `PaddleOCR-LICENSE.txt` and `RapidOCR-LICENSE.txt` in this folder. The models are
  redistributed unmodified with their original file names and checksums recorded above.
- Runtime: [ONNX Runtime](https://github.com/microsoft/onnxruntime) 1.31.1 via
  `onnxruntime-node` (MIT). See `onnxruntime-LICENSE.txt`.

The recognition dictionary was compared byte-for-byte with the `character` metadata
embedded in `PP-OCRv6_rec_small.onnx` (18,708 entries) and matches. `electron/ocr-local.ts`
verifies the sizes/SHA-256 hashes above before using the local engine; a missing or
modified model disables the local path and falls back to Windows OCR.

Miyo's OCR pipeline implementation is original code in `electron/ocr-pipeline.cjs` and
`electron/ocr-local.ts`, following the PP-OCR detection/recognition flow (DBNet boxes,
perspective crop, CTC decode) and using only ONNX Runtime Node. The ONNX Runtime binding
and DLL are unpacked from the asar for the utility-process worker; models stay as real
files under `resources/ocr/` (the native runtime cannot read them from an asar). Miyo is
not affiliated with or endorsed by PaddleOCR, RapidOCR or Microsoft.
