import face_recognition
import cv2
import numpy as np
import json
from typing import Optional, Tuple, List
from PIL import Image
import io


class FaceRecognitionService:
    def __init__(self, tolerance: float = 0.6, model: str = "hog"):
        self.tolerance = tolerance
        self.model = model
        self.known_face_encodings = []
        self.known_face_names = []

    def encode_face_from_image(self, image_path: str) -> Optional[str]:
        """Encode a face from an image file"""
        try:
            image = face_recognition.load_image_file(image_path)
            face_encodings = face_recognition.face_encodings(image)
            if face_encodings:
                encoding = face_encodings[0]
                return json.dumps(encoding.tolist())
            return None
        except Exception as e:
            print(f"Error encoding face: {e}")
            return None

    def encode_face_from_bytes(self, image_bytes: bytes) -> Optional[str]:
        """Encode a face from image bytes"""
        try:
            image = Image.open(io.BytesIO(image_bytes))
            image_np = np.array(image)
            face_encodings = face_recognition.face_encodings(image_np)
            if face_encodings:
                encoding = face_encodings[0]
                return json.dumps(encoding.tolist())
            return None
        except Exception as e:
            print(f"Error encoding face from bytes: {e}")
            return None

    def recognize_face(
        self, image_bytes: bytes, known_encodings: List[str]
    ) -> Tuple[Optional[int], float]:
        """
        Recognize a face from image bytes
        Returns: (student_id, confidence_score) or (None, 0.0)
        """
        try:
            image = Image.open(io.BytesIO(image_bytes))
            image_np = np.array(image)
            face_encodings = face_recognition.face_encodings(image_np)

            if not face_encodings:
                return None, 0.0

            unknown_encoding = face_encodings[0]

            # Compare with known faces
            best_match_index = None
            best_distance = float("inf")

            for idx, known_encoding_json in enumerate(known_encodings):
                known_encoding = np.array(json.loads(known_encoding_json))
                distance = face_recognition.face_distance(
                    [known_encoding], unknown_encoding
                )[0]

                if distance < best_distance:
                    best_distance = distance
                    best_match_index = idx

            # If distance is within tolerance, return match
            if best_distance <= self.tolerance:
                confidence = 1 - best_distance
                return best_match_index, confidence

            return None, 0.0

        except Exception as e:
            print(f"Error recognizing face: {e}")
            return None, 0.0

    def detect_faces_in_frame(self, image_bytes: bytes) -> List[Tuple[int, int, int, int]]:
        """Detect faces in an image frame"""
        try:
            image = Image.open(io.BytesIO(image_bytes))
            image_np = np.array(image)
            face_locations = face_recognition.face_locations(image_np, model=self.model)
            return face_locations
        except Exception as e:
            print(f"Error detecting faces: {e}")
            return []
