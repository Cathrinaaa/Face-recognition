"use client"

import type React from "react"
import { useState, useRef, useEffect } from "react"
import axios from "axios"
import { Camera, Trash2, Users, Video, RotateCcw } from "lucide-react"
import { useAuth } from "@/lib/auth-context"

interface Student {
  id: number
  first_name: string
  last_name: string
  year: string
  email: string
}

const API_BASE_URL = "http://localhost:8000/api"

export default function StudentManagement() {
  const { token } = useAuth()
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    year: "",
    email: "",
  })
  const [message, setMessage] = useState("")
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [capturedImage, setCapturedImage] = useState<Blob | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    fetchStudents()
  }, [token])

  // Auto-start camera when component loads
  useEffect(() => {
    // Small delay to ensure component is fully mounted
    const timer = setTimeout(() => {
      console.log("Auto-starting camera...")
      startCamera().catch(err => {
        console.error("Auto-start camera failed:", err)
        // Error is already handled in startCamera function
        // This is expected - browsers require user interaction for camera access
      })
    }, 500) // Increased delay to ensure component is ready
    
    // Cleanup: stop camera when component unmounts
    return () => {
      clearTimeout(timer)
      // Ensure all camera streams are stopped
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => {
          track.stop()
          track.enabled = false
        })
        streamRef.current = null
      }
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream
        stream.getTracks().forEach(track => {
          track.stop()
          track.enabled = false
        })
        videoRef.current.srcObject = null
      }
      setCameraActive(false)
      setCameraLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Ensure video plays when camera is active
  useEffect(() => {
    if (cameraActive && videoRef.current && videoRef.current.srcObject) {
      videoRef.current.play().catch(err => {
        console.error("Video play error:", err)
      })
    }
  }, [cameraActive])

  const fetchStudents = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/students/`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setStudents(response.data)
    } catch (error) {
      console.error("Error fetching students:", error)
    }
  }

  const startCamera = async () => {
    // Prevent multiple simultaneous starts
    if (cameraLoading || cameraActive) {
      console.log("Camera already starting or active")
      return
    }
    
    // First, ensure any existing stream is properly stopped
    if (streamRef.current) {
      console.log("Stopping existing stream before starting new one")
      streamRef.current.getTracks().forEach(track => {
        track.stop()
        track.enabled = false
      })
      streamRef.current = null
    }
    
    if (videoRef.current?.srcObject) {
      const oldStream = videoRef.current.srcObject as MediaStream
      oldStream.getTracks().forEach(track => {
        track.stop()
        track.enabled = false
      })
      videoRef.current.srcObject = null
    }
    
    // Small delay to ensure previous stream is fully released
    await new Promise(resolve => setTimeout(resolve, 100))
    
    setCameraLoading(true)
    setMessage("Requesting camera access...")
    console.log("Starting camera...")
    
    try {
      // Check if getUserMedia is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Camera API not supported in this browser")
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: "user"
        },
      })
      
      console.log("Camera stream obtained:", stream)
      
      // Store stream reference for cleanup
      streamRef.current = stream
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        
        // Wait for video to be ready
        const playPromise = videoRef.current.play()
        
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              console.log("Video playing successfully")
              setCameraActive(true)
              setCameraLoading(false)
              setMessage("Camera started - You should see your face now")
            })
            .catch(err => {
              console.error("Play error:", err)
              setCameraLoading(false)
              setMessage("Camera started but video playback failed. Please try again.")
            })
        }
        
        videoRef.current.onloadedmetadata = () => {
          console.log("Video metadata loaded")
          if (videoRef.current) {
            videoRef.current.play().catch(err => console.error("Play error on metadata:", err))
          }
        }
      } else {
        setCameraLoading(false)
        setMessage("Video element not found")
      }
    } catch (error: any) {
      console.error("Camera error:", error)
      setCameraLoading(false)
      setCameraActive(false)
      
      let errorMessage = "Camera access denied"
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        errorMessage = "Camera permission denied. Please click 'Start Camera' button to grant permission."
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        errorMessage = "No camera found. Please connect a camera and try again."
      } else if (error.name === "NotReadableError" || error.name === "TrackStartError") {
        errorMessage = "Camera is being used by another application or browser tab. Please close other applications using the camera, refresh the page, and try again."
        // Try to clean up any existing streams
        stopCamera()
      } else if (error.name === "OverconstrainedError") {
        errorMessage = "Camera constraints not supported. Please try clicking 'Start Camera'."
      } else if (error.name === "NotSupportedError") {
        errorMessage = "Camera API not supported in this browser. Please use a modern browser."
      } else {
        errorMessage = error.message || "Camera failed to start. Please click 'Start Camera' button to try again."
      }
      
      setMessage(errorMessage)
      console.log("Camera error details:", {
        name: error.name,
        message: error.message,
        stack: error.stack
      })
    }
  }

  const stopCamera = () => {
    // Stop stream from ref
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop()
        track.enabled = false
      })
      streamRef.current = null
    }
    
    // Stop stream from video element
    const stream = videoRef.current?.srcObject as MediaStream
    if (stream) {
      stream.getTracks().forEach((track) => {
        track.stop()
        track.enabled = false
      })
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null
      videoRef.current.pause()
    }
    
    setCameraActive(false)
    setCameraLoading(false)
  }

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return

    const context = canvasRef.current.getContext("2d")
    if (!context) return

    canvasRef.current.width = videoRef.current.videoWidth
    canvasRef.current.height = videoRef.current.videoHeight
    
    // Flip the image back to normal orientation (unmirror)
    context.translate(canvasRef.current.width, 0)
    context.scale(-1, 1)
    context.drawImage(videoRef.current, 0, 0)

    canvasRef.current.toBlob((blob) => {
      if (blob) {
        setCapturedImage(blob)
        const reader = new FileReader()
        reader.onloadend = () => {
          const result = reader.result as string
          setImagePreview(result)
          console.log("Image captured and preview set:", result ? "Image data available" : "No image data")
        }
        reader.onerror = () => {
          console.error("Error reading image blob")
          setMessage("Error processing captured image")
        }
        reader.readAsDataURL(blob)
        stopCamera()
        setMessage("Photo captured! Review the image below.")
      }
    }, "image/jpeg", 0.95)
  }

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validate all fields are filled
    if (!formData.first_name.trim()) {
      setMessage("Please enter first name")
      return
    }
    if (!formData.last_name.trim()) {
      setMessage("Please enter last name")
      return
    }
    if (!formData.year) {
      setMessage("Please select a year")
      return
    }
    if (!formData.email.trim()) {
      setMessage("Please enter email")
      return
    }
    if (!capturedImage) {
      setMessage("Please capture a photo")
      return
    }

    setLoading(true)
    try {
      const formDataWithImage = new FormData()
      formDataWithImage.append("first_name", formData.first_name.trim())
      formDataWithImage.append("last_name", formData.last_name.trim())
      formDataWithImage.append("year", formData.year)
      formDataWithImage.append("email", formData.email.trim())
      formDataWithImage.append("image", capturedImage)

      await axios.post(`${API_BASE_URL}/students/`, formDataWithImage, {
        headers: {
          "Content-Type": "multipart/form-data",
          Authorization: `Bearer ${token}`,
        },
      })

      setMessage("Student added successfully!")
      setFormData({ first_name: "", last_name: "", year: "", email: "" })
      setCapturedImage(null)
      setImagePreview(null)
      fetchStudents()
    } catch (error: any) {
      console.error("Add student error:", error)
      const detail = error.response?.data?.detail;
      
      if (typeof detail === "string") {
        setMessage(detail);
      } else if (Array.isArray(detail) && detail.length > 0) {
        // Handle FastAPI validation errors (array of error objects)
        // Format: [{type: "missing", loc: ["body", "first_name"], msg: "Field required", ...}, ...]
        const errorMessages = detail.map((err: any) => {
          if (typeof err === "object") {
            const field = Array.isArray(err.loc) ? err.loc[err.loc.length - 1] : "field";
            const message = err.msg || "Field required";
            return `${field}: ${message}`;
          }
          return String(err);
        });
        setMessage(errorMessages.join(". "));
      } else if (detail && typeof detail === "object" && detail.msg) {
        setMessage(detail.msg);
      } else if (error.response?.data?.message) {
        setMessage(error.response.data.message);
      } else if (error.response?.status === 422) {
        setMessage("Validation error: Please check that all fields are filled correctly");
      } else {
        setMessage("Error adding student. Please try again.");
      }
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteStudent = async (id: number) => {
    if (confirm("Are you sure you want to delete this student?")) {
      try {
        await axios.delete(`${API_BASE_URL}/students/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        setMessage("Student deleted successfully")
        fetchStudents()
      } catch (error) {
        setMessage("Error deleting student")
      }
    }
  }

  return (
    <div className="space-y-8">
      <div className="grid md:grid-cols-2 gap-8">
        {/* Form Section */}
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Users size={28} className="text-indigo-600" />
            Add New Student
          </h2>

          <form onSubmit={handleAddStudent} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">First Name</label>
              <input
                type="text"
                name="first_name"
                value={formData.first_name}
                onChange={handleFormChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
              <input
                type="text"
                name="last_name"
                value={formData.last_name}
                onChange={handleFormChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
              <select
                name="year"
                value={formData.year}
                onChange={handleFormChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="">Select Year</option>
                <option value="1st Year">1st Year</option>
                <option value="2nd Year">2nd Year</option>
                <option value="3rd Year">3rd Year</option>
                <option value="4th Year">4th Year</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleFormChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                
              />
            </div>

            {message && (
              <div
                className={`p-3 rounded-lg ${
                  typeof message === "string" && message.includes("Error") ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"
                }`}
              >
                {typeof message === "string" ? message : String(message)}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !capturedImage}
              className="w-full bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition disabled:opacity-50"
            >
              {loading ? "Adding Student..." : "Add Student"}
            </button>
          </form>
        </div>

        {/* Camera Section */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
            <Camera size={24} className="text-indigo-600" />
            Capture Photo
          </h3>

          <div className="bg-black rounded-lg overflow-hidden shadow-lg border-2 border-gray-300 relative" style={{ minHeight: '300px' }}>
            {/* Captured image preview - Show first if available */}
            {imagePreview ? (
              <div className="w-full aspect-video bg-gray-900 flex items-center justify-center min-h-[300px] relative">
                <img 
                  src={imagePreview} 
                  alt="Captured Photo" 
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    console.error("Error loading image preview")
                    setMessage("Error displaying captured image")
                  }}
                />
                <div className="absolute top-2 left-2 bg-green-500 text-white px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 z-40">
                  <Camera size={12} />
                  Photo Captured
                </div>
              </div>
            ) : (
              <>
                {/* Video element - always present for ref attachment */}
                <video 
                  ref={videoRef} 
                  autoPlay 
                  playsInline 
                  muted
                  className={`w-full h-full object-cover bg-black ${cameraActive ? '' : 'hidden'}`}
                  style={{ 
                    transform: 'scaleX(-1)', 
                    minHeight: '300px',
                    width: '100%',
                    height: 'auto',
                    display: cameraActive ? 'block' : 'none',
                    visibility: cameraActive ? 'visible' : 'hidden',
                    opacity: cameraActive ? 1 : 0
                  }}
                  onLoadedMetadata={() => {
                    console.log("Video metadata loaded")
                    if (videoRef.current) {
                      videoRef.current.play().catch(console.error)
                    }
                  }}
                  onPlay={() => {
                    console.log("Video is playing")
                    setCameraActive(true)
                  }}
                />
                
                {/* Loading overlay */}
                {cameraLoading && (
                  <div className="absolute inset-0 w-full aspect-video bg-gray-800 flex items-center justify-center min-h-[300px] z-20">
                    <div className="flex flex-col items-center gap-3">
                      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
                      <p className="text-white text-sm">Starting camera...</p>
                    </div>
                  </div>
                )}
                
                {/* Active camera overlay */}
                {cameraActive && !cameraLoading && (
                  <div className="absolute top-2 right-2 bg-green-500 text-white px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 z-10">
                    <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                    LIVE
                  </div>
                )}
                
                {/* Inactive camera placeholder */}
                {!cameraActive && !cameraLoading && (
                  <div className="absolute inset-0 w-full aspect-video bg-gray-200 flex items-center justify-center min-h-[300px]">
                    <div className="flex flex-col items-center gap-2">
                      <Camera size={48} className="text-gray-400" />
                      <p className="text-sm text-gray-500">Camera not active</p>
                      <p className="text-xs text-gray-400">Camera is starting automatically...</p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          <div className="space-y-2">
            {cameraLoading ? (
              <div className="w-full bg-indigo-100 text-indigo-700 py-2 rounded-lg font-semibold transition flex items-center justify-center gap-2">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-700"></div>
                Starting Camera...
              </div>
            ) : cameraActive ? (
              <>
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="w-full bg-green-600 text-white py-2 rounded-lg font-semibold hover:bg-green-700 transition flex items-center justify-center gap-2"
                >
                  <Camera size={20} />
                  Capture Photo
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="w-full bg-gray-600 text-white py-2 rounded-lg font-semibold hover:bg-gray-700 transition flex items-center justify-center gap-2"
                >
                  <RotateCcw size={20} />
                  Stop Camera
                </button>
              </>
            ) : (
              <div className="space-y-2">
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
                  <p className="text-xs text-yellow-800 text-center">
                    <strong>Note:</strong> Browsers require a click to start the camera for security.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startCamera}
                  className="w-full bg-indigo-600 text-white py-2 rounded-lg font-semibold hover:bg-indigo-700 transition flex items-center justify-center gap-2"
                >
                  <Video size={20} />
                  Start Camera
                </button>
              </div>
            )}

            {capturedImage && (
              <button
                type="button"
                onClick={() => {
                  setCapturedImage(null)
                  setImagePreview(null)
                }}
                className="w-full bg-red-100 text-red-600 py-2 rounded-lg font-semibold hover:bg-red-200 transition"
              >
                Clear Photo
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Students List */}
      <div className="space-y-4">
        <h2 className="text-2xl font-bold text-gray-800">Registered Students</h2>
        {students.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-lg">
            <p className="text-gray-500">No students registered yet</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {students.map((student) => (
              <div key={student.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-lg transition">
                <h3 className="font-semibold text-gray-800">
                  {student.first_name} {student.last_name}
                </h3>
                <p className="text-sm text-gray-600">Year: {student.year}</p>
                <p className="text-sm text-gray-600">Email: {student.email}</p>
                <button
                  onClick={() => handleDeleteStudent(student.id)}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 bg-red-100 text-red-600 rounded hover:bg-red-200 transition"
                >
                  <Trash2 size={16} />
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
