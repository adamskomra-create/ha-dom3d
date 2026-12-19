# Modele wykrywania dla Frigate

YOLOv9 (t i s) wyeksportowane do ONNX 320x320 według instrukcji z dokumentacji Frigate
(`model_type: yolo-generic`, `input_tensor: nchw`, `input_dtype: float`, etymiety COCO-80).

Źródło wag: https://github.com/WongKinYiu/yolov9 (wydanie v0.1, pliki `*-converted.pt`), licencja GPL-3.0.
Dodatek „Dom” pobiera je na żądanie administratora do `/media/frigate-models/`.
