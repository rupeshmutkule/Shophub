import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Canvas, IText, Image as FabricImage } from "fabric";
import API_BASE_URL from "../config/api";

const FAKESTORE_URL = "https://fakestoreapi.com/products";
// Canvas covers full T-shirt so user can place on sleeves too
const CANVAS_W = 520;
const CANVAS_H = 620;

function loadCanvasState(canvas, json) {
  if (!json) return Promise.resolve();
  try {
    const result = canvas.loadFromJSON(json);
    if (result && typeof result.then === "function") {
      return result.then(() => {
        canvas.renderAll();
      });
    }
  } catch {
    // Older Fabric builds use a callback as the second argument.
  }
  return new Promise((resolve) => {
    canvas.loadFromJSON(json, () => {
      canvas.renderAll();
      resolve();
    });
  });
}

function Customize({ onAddToCart }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [product, setProduct] = useState(location.state?.product || null);
  const [loading, setLoading] = useState(!location.state?.product);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const canvasRef = useRef(null);
  const fabricRef = useRef(null);
  const [adding, setAdding] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [frontDesignUrl, setFrontDesignUrl] = useState(null);
  const [backDesignUrl, setBackDesignUrl] = useState(null);
  const [showBothDesigns, setShowBothDesigns] = useState(false);
  const [bothDesignsIndex, setBothDesignsIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState(''); // No default - user must select
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  // Text styling controls
  const [textColor, setTextColor] = useState('#000000'); // Default black
  const [fontSize, setFontSize] = useState(28); // Default font size
  const [fontFamily, setFontFamily] = useState('Arial'); // Default font family
  const frontCanvasRef = useRef(null);
  const backCanvasRef = useRef(null);
  const frontDesignRef = useRef(null);
  const backDesignRef = useRef(null);
  const sideRef = useRef(0);
  const saveTimer = useRef(null);
  const restoreLock = useRef(false);
  const autoSaveRef = useRef(() => {});
  const stageRef = useRef(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [scale, setScale] = useState(1);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [loadError, setLoadError] = useState('');

  const isClothing = product && (product.category === "men's clothing" || product.category === "women's clothing" || product.category === "t-shirts");
  
  // Available font families
  const fontFamilies = [
    'Arial',
    'Helvetica',
    'Times New Roman',
    'Georgia',
    'Courier New',
    'Verdana',
    'Comic Sans MS',
    'Impact',
    'Trebuchet MS',
    'Palatino',
    'Garamond',
    'Bookman',
    'Tahoma',
    'Lucida Console'
  ];
  
  // Note: Customize page doesn't receive user prop, but admins typically don't access customize page
  // If needed in future, pass user prop from App.js

  // Get product images
  const getProductImages = () => {
    if (!product) return [];
    
    // Handle MongoDB products with images array
    if (product.images && product.images.length > 0) {
      return product.images.map(img => typeof img === 'string' ? img : img.url);
    }
    
    // Fallback to single image
    const singleImage = product.photo || product.image;
    return singleImage ? [singleImage] : [];
  };

  const productImages = getProductImages();
  const currentImage = productImages[currentImageIndex] || product?.image || product?.photo;
  const productName = product?.name || product?.title || "Product";
  const productPrice = Number(product?.price ?? product?.pricing?.basePrice ?? 0);

  useEffect(() => {
    if (product) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        // Try MongoDB first
        try {
          const mongoRes = await fetch(`${API_BASE_URL}/api/products/${id}`);
          if (mongoRes.ok) {
            const p = await mongoRes.json();
            if (!cancelled) {
              setProduct(p);
              return;
            }
          }
        } catch (e) {
          // Fallback to FakeStore
        }

        if (!/^\d+$/.test(String(id))) {
          if (!cancelled) setLoadError('Product not found');
          return;
        }

        const res = await fetch(`${FAKESTORE_URL}/${id}`);
        const p = await res.json();
        if (!cancelled) setProduct(p);
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Could not load this product');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [id, product]);

  const canvasProductId = product?._id || product?.id || "";

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = new Canvas(canvasRef.current, {
      width: CANVAS_W,
      height: CANVAS_H,
      backgroundColor: "transparent",
      selection: true,
    });
    fabricRef.current = canvas;

    // Add event listeners for object selection
    const markChanged = () => {
      if (!restoreLock.current) autoSaveRef.current();
    };
    canvas.on('object:added', markChanged);
    canvas.on('object:modified', markChanged);
    canvas.on('object:removed', markChanged);
    canvas.on('text:changed', markChanged);
    setCanvasReady(true);

    return () => {
      canvas.dispose();
      fabricRef.current = null;
      setCanvasReady(false);
    };
  }, [canvasProductId]);

  const handleAddText = () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const text = new IText("Your Text", {
      left: canvas.getWidth() / 2,
      top: canvas.getHeight() / 2,
      originX: "center",
      originY: "center",
      fill: textColor,
      fontSize: fontSize,
      fontFamily: fontFamily,
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.renderAll();
  };

  // Update selected text color
  const handleTextColorChange = (color) => {
    setTextColor(color);
    const canvas = fabricRef.current;
    if (!canvas) return;
    const activeObject = canvas.getActiveObject();
    if (activeObject && activeObject.type === 'i-text') {
      activeObject.set('fill', color);
      canvas.renderAll();
    }
  };

  // Update selected text font size
  const handleFontSizeChange = (size) => {
    setFontSize(size);
    const canvas = fabricRef.current;
    if (!canvas) return;
    const activeObject = canvas.getActiveObject();
    if (activeObject && activeObject.type === 'i-text') {
      activeObject.set('fontSize', size);
      canvas.renderAll();
    }
  };

  // Update selected text font family
  const handleFontFamilyChange = (family) => {
    setFontFamily(family);
    const canvas = fabricRef.current;
    if (!canvas) return;
    const activeObject = canvas.getActiveObject();
    if (activeObject && activeObject.type === 'i-text') {
      activeObject.set('fontFamily', family);
      canvas.renderAll();
    }
  };

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const canvas = fabricRef.current;
    if (!canvas) return;

    // Convert file to base64 to avoid blob URL issues
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const base64Url = event.target.result;
        const img = await FabricImage.fromURL(base64Url, { crossOrigin: "anonymous" });

        // Center it and scale to fit
        img.set({
          left: canvas.getWidth() / 2,
          top: canvas.getHeight() / 2,
          originX: "center",
          originY: "center",
          selectable: true,
        });
        img.scaleToWidth(canvas.getWidth() * 0.35);

        canvas.add(img);
        canvas.setActiveObject(img);
        canvas.renderAll();
      } catch (err) {
        console.error('Error loading image:', err);
        alert('Failed to load image. Please try again.');
      }
    };
    reader.readAsDataURL(file);
    
    // Allow uploading same file again
    e.target.value = "";
  };

  const handleBringToFront = () => {
    if (productImages.length > 0 && currentImageIndex !== 0) switchSide(0);
  };

  const handleSendToBack = () => {
    if (productImages.length > 1 && currentImageIndex === 0) {
      switchSide(productImages.length - 1);
    }
  };

  const handleDeleteSelected = () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (obj) {
      canvas.remove(obj);
      canvas.renderAll();
      
      // Check if canvas is now empty
      const remainingObjects = canvas.getObjects().length;
      
      // If canvas is empty and we're on a saved design side, clear that saved design
      if (remainingObjects === 0) {
        if (currentImageIndex === 0 && frontDesignUrl) {
          // Clear front design if we're on front side and it's now empty
          setFrontDesignUrl(null);
        } else if (currentImageIndex > 0 && backDesignUrl) {
          // Clear back design if we're on back side and it's now empty
          setBackDesignUrl(null);
        }
      }
    }
  };

  const createCompositeImage = async (canvas, imageUrl = null) => {
    console.log('🎨 Starting composite image creation...');
    
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = CANVAS_W;
    tempCanvas.height = CANVAS_H;
    const ctx = tempCanvas.getContext('2d');

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    console.log('   ✓ White background drawn');

    // Load product image - use provided imageUrl or currentImage
    const imageToUse = imageUrl || currentImage;
    console.log('   - Using image:', imageToUse);
    
    const productImg = new Image();
    productImg.crossOrigin = 'anonymous';
    
    await new Promise((resolve) => {
      productImg.onload = () => {
        console.log('   ✓ Product image loaded');
        
        // Draw product (centered and scaled)
        const imgAspect = productImg.width / productImg.height;
        const canvasAspect = CANVAS_W / CANVAS_H;
        let drawWidth, drawHeight, drawX, drawY;
        
        if (imgAspect > canvasAspect) {
          drawHeight = CANVAS_H;
          drawWidth = drawHeight * imgAspect;
          drawX = (CANVAS_W - drawWidth) / 2;
          drawY = 0;
        } else {
          drawWidth = CANVAS_W;
          drawHeight = drawWidth / imgAspect;
          drawX = 0;
          drawY = (CANVAS_H - drawHeight) / 2;
        }
        
        ctx.drawImage(productImg, drawX, drawY, drawWidth, drawHeight);
        console.log('   ✓ Product drawn at', { drawX, drawY, drawWidth, drawHeight });
        resolve();
      };
      
      productImg.onerror = () => {
        console.log('   ⚠ Product image failed, using white background');
        resolve();
      };
      
      // Use the image URL
      productImg.src = imageToUse;
    });

    // Extract canvas overlay with maximum quality
    const canvasDataUrl = canvas.toDataURL({ 
      format: 'png', 
      quality: 1.0,
      multiplier: 1
    });
    console.log('   ✓ Canvas extracted, size:', canvasDataUrl.length);
    
    // Draw canvas overlay on top
    const canvasImg = new Image();
    await new Promise((resolve) => {
      canvasImg.onload = () => {
        console.log('   ✓ Canvas overlay loaded, drawing on top...');
        ctx.drawImage(canvasImg, 0, 0, CANVAS_W, CANVAS_H);
        console.log('   ✓ Canvas overlay drawn');
        resolve();
      };
      canvasImg.onerror = () => {
        console.error('   ✗ Overlay failed');
        resolve();
      };
      canvasImg.src = canvasDataUrl;
    });

    // Get final composite
    const finalUrl = tempCanvas.toDataURL('image/png', 0.9);
    console.log('   ✓ Composite created, size:', finalUrl.length);
    
    return finalUrl;
  };

  const designKey = `shophub-design-${id}`;

  const persistDraft = (extra = {}) => {
    try {
      localStorage.setItem(designKey, JSON.stringify({
        frontCanvas: frontCanvasRef.current,
        backCanvas: backCanvasRef.current,
        size: extra.size ?? selectedSize,
        quantity: extra.quantity ?? selectedQuantity,
      }));
      setSaveStatus("saved");
    } catch {
      setSaveStatus("session");
    }
  };

  const snapshotCurrentSide = () => {
    const canvas = fabricRef.current;
    if (!canvas || restoreLock.current) return;
    const empty = canvas.getObjects().length === 0;
    const json = empty ? null : canvas.toJSON();
    if (sideRef.current === 0) {
      frontCanvasRef.current = json;
      if (empty) {
        frontDesignRef.current = null;
        setFrontDesignUrl(null);
      }
    } else {
      backCanvasRef.current = json;
      if (empty) {
        backDesignRef.current = null;
        setBackDesignUrl(null);
      }
    }
  };

  const flushDesign = async () => {
    const canvas = fabricRef.current;
    if (!canvas || restoreLock.current) return;
    snapshotCurrentSide();
    persistDraft();
    if (canvas.getObjects().length === 0) return;
    const side = sideRef.current;
    const imageUrl = side === 0
      ? (productImages[0] || currentImage)
      : (productImages[productImages.length - 1] || currentImage);
    try {
      const composite = await createCompositeImage(canvas, imageUrl);
      if (side === 0) {
        frontDesignRef.current = composite;
        setFrontDesignUrl(composite);
      } else {
        backDesignRef.current = composite;
        setBackDesignUrl(composite);
      }
      setSaveStatus("saved");
    } catch (err) {
      console.error("Auto-save preview failed:", err);
      setSaveStatus("session");
    }
  };

  const scheduleAutoSave = () => {
    setSaveStatus("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      flushDesign();
    }, 700);
  };
  autoSaveRef.current = scheduleAutoSave;

  const handleSavePreview = async () => {
    const canvas = fabricRef.current;
    if (!canvas || canvas.getObjects().length === 0) {
      alert("Please add some text or logo first!");
      return;
    }

    console.log('💾 Creating preview...');
    
    try {
      const compositeUrl = await createCompositeImage(canvas, currentImage);
      setPreviewUrl(compositeUrl);
      setShowPreview(true);
    } catch (err) {
      console.error('❌ Error creating preview:', err);
      alert('Failed to create preview. Check console for details.');
    }
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(designKey);
      if (raw) {
        const draft = JSON.parse(raw);
        frontCanvasRef.current = draft.frontCanvas || null;
        backCanvasRef.current = draft.backCanvas || null;
        if (draft.size) setSelectedSize(draft.size);
        if (draft.quantity) setSelectedQuantity(draft.quantity);
      }
    } catch {
      // Keep an in-memory design if stored JSON cannot be read.
    }
    setDraftReady(true);
  }, [designKey]);

  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvasReady || !draftReady || !canvas || !frontCanvasRef.current) return undefined;
    let cancelled = false;
    restoreLock.current = true;
    loadCanvasState(canvas, frontCanvasRef.current).finally(() => {
      if (!cancelled) restoreLock.current = false;
    });
    return () => {
      cancelled = true;
    };
  }, [canvasReady, draftReady]);

  useEffect(() => {
    if (!draftReady) return;
    persistDraft();
    // Persist size and quantity alongside the latest canvas refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSize, selectedQuantity, draftReady]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const update = () => setScale(Math.min(1, el.clientWidth / CANVAS_W));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [product]);

  const switchSide = async (nextIndex) => {
    const canvas = fabricRef.current;
    if (!canvas) {
      sideRef.current = nextIndex;
      setCurrentImageIndex(nextIndex);
      return;
    }
    clearTimeout(saveTimer.current);
    await flushDesign();
    restoreLock.current = true;
    canvas.discardActiveObject();
    canvas.clear();
    const nextState = nextIndex === 0 ? frontCanvasRef.current : backCanvasRef.current;
    if (nextState) await loadCanvasState(canvas, nextState);
    else canvas.renderAll();
    sideRef.current = nextIndex;
    setCurrentImageIndex(nextIndex);
    restoreLock.current = false;
  };

  const handleAddToCartClick = async () => {
    if (!onAddToCart || !product) return;
    
    // Validate size selection for clothing
    if (isClothing && !selectedSize) {
      alert('⚠️ Please select a size before adding to cart');
      return;
    }
    
    await flushDesign();
    const canvas = fabricRef.current;
    const hasCustomization = Boolean(
      (canvas && canvas.getObjects().length > 0) ||
      frontCanvasRef.current ||
      backCanvasRef.current
    );
    
    if (!hasCustomization) {
      alert("Please add some text or logo first!");
      return;
    }

    setAdding(true);

    try {
      const compositeDataUrl = frontDesignRef.current || backDesignRef.current || await createCompositeImage(canvas, currentImage);
      
      const response = await fetch(`${API_BASE_URL}/api/uploads/custom-design`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageData: compositeDataUrl }),
      });
      
      const data = await response.json();
      const uploadedUrl = data?.url || null;
      
      if (!uploadedUrl) {
        throw new Error('Cloudinary upload failed - no URL returned');
      }
      
      const normalized = {
        name: productName,
        price: productPrice,
        rating: typeof product.rating === "object" ? (product.rating?.rate ?? 0) : (product.rating ?? 0),
        photo: product.photo || product.image || productImages[0],
        description: product.description,
        fakestoreId: product.id || product._id,
        customDesignUrl: uploadedUrl,
        isCustomized: true,
        customizationPreview: uploadedUrl,
        frontDesignUrl: frontDesignRef.current || null,
        backDesignUrl: backDesignRef.current || null,
        ...(isClothing && { size: selectedSize }),
        quantity: selectedQuantity,
      };
      
      onAddToCart(normalized);
      navigate("/carts");
      
    } catch (err) {
      console.error('❌ Error creating composite:', err);
      alert('Failed to create design. Please try again or check console for details.');
    } finally {
      setAdding(false);
    }
  };

  const handleSkipAndAddClick = () => {
    if (!onAddToCart || !product) return;
    
    // Validate size selection for clothing
    if (isClothing && !selectedSize) {
      alert('⚠️ Please select a size before adding to cart');
      return;
    }
    
    const normalized = {
      name: productName,
      price: productPrice,
      rating: typeof product.rating === "object" ? (product.rating?.rate ?? 0) : (product.rating ?? 0),
      photo: product.photo || product.image || productImages[0],
      description: product.description,
      fakestoreId: product.id || product._id,
      customDesignUrl: null,
      isCustomized: false,
      customizationPreview: null,
      ...(isClothing && { size: selectedSize }),
      quantity: selectedQuantity,
    };
    
    onAddToCart(normalized);
    navigate("/carts");
  };

  const handleBuyNowClick = async () => {
    if (!product) return;
    
    // Validate size selection for clothing
    if (isClothing && !selectedSize) {
      alert('⚠️ Please select a size before proceeding');
      return;
    }
    
    await flushDesign();
    const canvas = fabricRef.current;
    const hasCustomization = Boolean(
      (canvas && canvas.getObjects().length > 0) ||
      frontCanvasRef.current ||
      backCanvasRef.current
    );
    
    if (hasCustomization) {
      setAdding(true);

      try {
        const compositeDataUrl = frontDesignRef.current || backDesignRef.current || await createCompositeImage(canvas, currentImage);
        
        const response = await fetch(`${API_BASE_URL}/api/uploads/custom-design`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageData: compositeDataUrl }),
        });
        
        const data = await response.json();
        const uploadedUrl = data?.url || null;
        
        if (!uploadedUrl) {
          throw new Error('Cloudinary upload failed - no URL returned');
        }
        
        const normalized = {
          name: productName,
          price: productPrice,
          rating: typeof product.rating === "object" ? (product.rating?.rate ?? 0) : (product.rating ?? 0),
          photo: product.photo || product.image || productImages[0],
          description: product.description,
          fakestoreId: product.id || product._id,
          customDesignUrl: uploadedUrl,
          isCustomized: true,
          customizationPreview: uploadedUrl,
          frontDesignUrl: frontDesignRef.current || null,
          backDesignUrl: backDesignRef.current || null,
          ...(isClothing && { size: selectedSize }),
          quantity: selectedQuantity,
        };
        
        navigate('/proceed', { state: { singleItem: normalized } });
        
      } catch (err) {
        console.error('❌ Error creating composite:', err);
        alert('Failed to create design. Please try again or check console for details.');
      } finally {
        setAdding(false);
      }
    } else {
      // Buy without customization
      const normalized = {
        name: productName,
        price: productPrice,
        rating: typeof product.rating === "object" ? (product.rating?.rate ?? 0) : (product.rating ?? 0),
        photo: product.photo || product.image || productImages[0],
        description: product.description,
        fakestoreId: product.id || product._id,
        customDesignUrl: null,
        isCustomized: false,
        customizationPreview: null,
        ...(isClothing && { size: selectedSize }),
        quantity: selectedQuantity,
      };
      
      navigate('/proceed', { state: { singleItem: normalized } });
    }
  };



  if (loadError && !product) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-lg font-semibold text-gray-800 mb-4">{loadError}</p>
          <button onClick={() => navigate(-1)} className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold">Go back</button>
        </div>
      </div>
    );
  }

  if (loading || !product) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-lg font-semibold text-gray-700">Preparing designer...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50 to-purple-50 py-6 sm:py-12 px-3 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto bg-white rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-8">
        <div className="flex flex-col md:flex-row gap-8">
          <div className="md:w-1/3 space-y-4">
            <div className="relative w-full h-64 bg-gray-50 rounded-2xl mb-4 flex items-center justify-center overflow-hidden">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={product.title}
                  className="w-full h-full object-contain"
                  loading="lazy"
                  onError={(e) => {
                    console.error('Failed to load image:', currentImage);
                    e.target.src = 'https://via.placeholder.com/400x400?text=Image+Not+Available';
                  }}
                />
              ) : (
                <div className="text-center p-4">
                  <svg className="w-16 h-16 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="text-sm text-gray-500">No image available</p>
                </div>
              )}
              {/* Image indicator badge */}
              <div className="absolute top-2 right-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-3 py-1 rounded-full font-bold text-xs shadow-lg">
                {currentImageIndex === 0 ? '👕 FRONT' : '🔄 BACK'}
              </div>
            </div>
            <h1 className="text-2xl font-extrabold text-gray-900">{productName}</h1>
            <p className="text-sm text-gray-500 capitalize">{product.category}</p>
            <p className="text-gray-700 text-sm">{product.description}</p>
            <p className="text-2xl font-extrabold text-indigo-700 mt-2">
              ₹{productPrice.toFixed(2)}
            </p>

            {/* Size and Quantity Selection - Always show in Customize page (admins don't typically access this page) */}
            {/* Size Selection - Only for clothing categories */}
            {isClothing && (
              <div className="mt-4 mb-4">
                <label className="block text-sm font-bold text-gray-700 mb-3">Select Size <span className="text-red-600">*</span></label>
                <div className="flex gap-2">
                  {['S', 'M', 'L', 'XL', 'XXL'].map((size) => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`w-12 h-12 rounded-lg font-bold text-sm transition-all duration-200 ${
                        selectedSize === size
                          ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg scale-105'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border-2 border-gray-300'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity Selection */}
            <div className="mb-4">
              <label className="block text-sm font-bold text-gray-700 mb-3">Select Quantity</label>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setSelectedQuantity(Math.max(1, selectedQuantity - 1))}
                  disabled={selectedQuantity === 1}
                  className={`w-10 h-10 rounded-lg font-bold text-xl transition-colors ${
                    selectedQuantity === 1
                      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                      : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                  }`}
                >
                  −
                </button>
                <span className="text-2xl font-bold text-gray-900 min-w-[60px] text-center">
                  {selectedQuantity}
                </span>
                <button
                  onClick={() => setSelectedQuantity(Math.min(99, selectedQuantity + 1))}
                  disabled={selectedQuantity === 99}
                  className={`w-10 h-10 rounded-lg font-bold text-xl transition-colors ${
                    selectedQuantity === 99
                      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                      : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                  }`}
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="md:w-2/3 flex flex-col gap-4">
            {/* Text Styling Controls */}
            <div className="bg-gradient-to-r from-purple-50 to-blue-50 border-2 border-purple-200 rounded-xl p-4">
              <h3 className="text-sm font-bold text-gray-800 mb-3">✏️ Text Styling</h3>
              <div className="flex flex-wrap gap-4 items-center mb-3">
                {/* Font Family Dropdown */}
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-gray-700">Font:</label>
                  <select
                    value={fontFamily}
                    onChange={(e) => handleFontFamilyChange(e.target.value)}
                    className="px-3 py-2 text-sm border-2 border-gray-300 rounded-lg focus:border-indigo-600 focus:outline-none transition-all cursor-pointer hover:border-indigo-400"
                    style={{ fontFamily: fontFamily }}
                  >
                    {fontFamilies.map((font) => (
                      <option key={font} value={font} style={{ fontFamily: font }}>
                        {font}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Font Color Picker */}
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-gray-700">Color:</label>
                  <div className="flex gap-2">
                    {/* Predefined colors */}
                    {['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF'].map((color) => (
                      <button
                        key={color}
                        onClick={() => handleTextColorChange(color)}
                        className={`w-8 h-8 rounded-lg border-2 transition-all ${
                          textColor === color ? 'border-indigo-600 scale-110 shadow-lg' : 'border-gray-300'
                        }`}
                        style={{ backgroundColor: color }}
                        title={color}
                      />
                    ))}
                    {/* Custom color picker */}
                    <label className="relative w-8 h-8 rounded-lg border-2 border-gray-300 cursor-pointer hover:border-indigo-400 transition-all overflow-hidden">
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => handleTextColorChange(e.target.value)}
                        className="absolute inset-0 w-full h-full cursor-pointer opacity-0"
                      />
                      <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-600">
                        +
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 items-center">
                {/* Font Size Slider */}
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <label className="text-xs font-bold text-gray-700">Size:</label>
                  <input
                    type="range"
                    min="12"
                    max="100"
                    value={fontSize}
                    onChange={(e) => handleFontSizeChange(Number(e.target.value))}
                    className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                  <span className="text-sm font-bold text-gray-800 min-w-[40px]">{fontSize}px</span>
                </div>
              </div>
              <p className="text-xs text-gray-600 mt-2">💡 Select text on canvas to change its font, color, and size</p>
            </div>

            <p className="text-xs font-semibold text-gray-500 mb-2">
              {saveStatus === "saving" ? "Saving design..." : saveStatus === "session" ? "Design kept for this visit" : "Front and back save automatically"}
              {frontDesignUrl ? " · Front ready" : ""}
              {backDesignUrl ? " · Back ready" : ""}
            </p>
            <div className="flex flex-wrap gap-2 sm:gap-3 mb-2">
              <button
                onClick={handleAddText}
                className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition whitespace-nowrap"
              >
                Add Text
              </button>
              <label className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-gray-100 text-gray-800 border border-gray-200 hover:bg-gray-200 transition cursor-pointer whitespace-nowrap">
                Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadImage}
                  className="hidden"
                />
              </label>
              <button
                onClick={handleSavePreview}
                className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-green-600 text-white hover:bg-green-700 transition whitespace-nowrap"
              >
                💾 Preview
              </button>
              <button
                onClick={handleBringToFront}
                className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition whitespace-nowrap ${
                  currentImageIndex === 0
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg'
                    : 'bg-white border border-gray-200 text-gray-800 hover:bg-gray-50'
                }`}
              >
                👕 Front {currentImageIndex === 0 ? '✓' : ''}
              </button>
              <button
                onClick={handleSendToBack}
                className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition whitespace-nowrap ${
                  currentImageIndex > 0
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg'
                    : 'bg-white border border-gray-200 text-gray-800 hover:bg-gray-50'
                }`}
              >
                🔄 Back {currentImageIndex > 0 ? '✓' : ''}
              </button>
              {frontDesignUrl && (
                <button
                  onClick={() => {
                    setFrontDesignUrl(null);
                    // If currently on front side, clear the canvas
                    if (currentImageIndex === 0) {
                      const canvas = fabricRef.current;
                      if (canvas) {
                        canvas.clear();
                        canvas.renderAll();
                      }
                    }
                    frontCanvasRef.current = null;
                    frontDesignRef.current = null;
                    persistDraft();
                  }}
                  className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-red-100 text-red-700 hover:bg-red-200 transition whitespace-nowrap border border-red-300"
                >
                  🗑️ Clear Front
                </button>
              )}
              {backDesignUrl && (
                <button
                  onClick={() => {
                    setBackDesignUrl(null);
                    // If currently on back side, clear the canvas
                    if (currentImageIndex > 0) {
                      const canvas = fabricRef.current;
                      if (canvas) {
                        canvas.clear();
                        canvas.renderAll();
                      }
                    }
                    backCanvasRef.current = null;
                    backDesignRef.current = null;
                    persistDraft();
                  }}
                  className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-red-100 text-red-700 hover:bg-red-200 transition whitespace-nowrap border border-red-300"
                >
                  🗑️ Clear Back
                </button>
              )}
              {(frontDesignUrl || backDesignUrl) && (
                <button
                  onClick={() => {
                    setShowBothDesigns(true);
                    setBothDesignsIndex(0);
                  }}
                  className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:from-purple-700 hover:to-pink-700 transition shadow-lg whitespace-nowrap"
                >
                  👀 View
                </button>
              )}
            </div>

            {/* Canvas container with extra top padding for buttons */}
            <div className="border-2 border-dashed border-gray-200 rounded-2xl bg-white flex items-center justify-center p-3 sm:p-6 pt-16">
              <div ref={stageRef} className="relative w-full max-w-[520px]">
                {/* Image indicator badge - positioned outside canvas */}
                <div className="absolute -top-12 right-0 bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-4 py-2 rounded-full font-bold text-sm shadow-lg flex items-center gap-2 z-20">
                  <span className="text-lg">{currentImageIndex === 0 ? '👕' : '🔄'}</span>
                  {currentImageIndex === 0 ? 'FRONT' : 'BACK'}
                </div>
                
                {/* Delete button - positioned outside canvas */}
                <button
                  onClick={handleDeleteSelected}
                  className="absolute -top-12 left-0 bg-red-600 text-white rounded-full p-2 shadow-lg hover:bg-red-700 transition z-20"
                  title="Delete selected element (click element first, then click this)"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
                
                {/* Product image as background */}
                <div className="relative w-full" style={{ height: CANVAS_H * scale }}>
                  <div
                    className="absolute top-0 left-0"
                    style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})`, transformOrigin: "top left" }}
                  >
                  <img
                    src={currentImage}
                    alt={productName}
                    className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none opacity-90"
                    draggable={false}
                  />
                  
                  <div className="absolute inset-0">
                    <canvas ref={canvasRef} className="block" />
                  </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 mt-4">
              <button
                onClick={handleSkipAndAddClick}
                className="flex-1 px-4 sm:px-6 py-2 sm:py-3 text-sm font-bold rounded-xl bg-white border-2 border-gray-300 text-gray-800 hover:border-gray-400 hover:bg-gray-50 transition shadow-sm"
              >
                Skip & Add to Cart
              </button>
              <button
                onClick={handleAddToCartClick}
                disabled={adding}
                className="flex-1 px-4 sm:px-6 py-2 sm:py-3 text-sm font-bold rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 transition shadow-md hover:shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {adding ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-4 w-4 sm:h-5 sm:w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span className="hidden sm:inline">Creating...</span>
                  </span>
                ) : (
                  <>
                    <span className="hidden sm:inline">✨ Add Customized</span>
                    <span className="sm:hidden">✨ Add</span>
                  </>
                )}
              </button>
            </div>
            
            <button
              onClick={handleBuyNowClick}
              disabled={adding}
              className="w-full px-4 sm:px-6 py-2 sm:py-3 text-sm font-bold rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white hover:from-green-600 hover:to-emerald-700 transition shadow-md hover:shadow-lg disabled:opacity-60 disabled:cursor-not-allowed mt-3"
            >
              {adding ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4 sm:h-5 sm:w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span className="hidden sm:inline">Processing...</span>
                  <span className="sm:hidden">Wait...</span>
                </span>
              ) : (
                <>
                  {(frontDesignUrl || backDesignUrl) ? (
                    <>
                      <span className="hidden sm:inline">🛒 Buy Customized Product</span>
                      <span className="sm:hidden">🛒 Buy Custom</span>
                    </>
                  ) : (
                    <>
                      <span className="hidden sm:inline">🛒 Buy Now</span>
                      <span className="sm:hidden">🛒 Buy</span>
                    </>
                  )}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {showPreview && previewUrl && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4" onClick={() => setShowPreview(false)}>
          <div className="relative max-w-4xl max-h-[90vh] bg-white rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setShowPreview(false)}
              className="absolute -top-4 -right-4 bg-red-600 text-white rounded-full p-3 shadow-lg hover:bg-red-700 transition z-10"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            
            <h3 className="text-2xl font-bold text-gray-900 mb-4">Preview: Product + Your Design</h3>
            <p className="text-sm text-gray-600 mb-4">This is what will be saved and shown in orders</p>
            
            <div className="bg-gray-100 p-4 rounded-xl mb-4">
              <img 
                src={previewUrl} 
                alt="Composite Preview" 
                className="max-w-full max-h-[60vh] object-contain mx-auto rounded-lg shadow-xl"
              />
            </div>
            
            <div className="flex gap-3 justify-center">
              <a 
                href={previewUrl} 
                download="my-design-preview.png"
                className="inline-block bg-indigo-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-indigo-700 transition"
              >
                Download Preview
              </a>
              <button
                onClick={() => setShowPreview(false)}
                className="bg-gray-200 text-gray-800 px-6 py-3 rounded-lg font-bold hover:bg-gray-300 transition"
              >
                Close
              </button>
            </div>
            
            <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
              <p className="text-sm text-blue-800">
                <strong>✓ Looks good?</strong> Click "Add Customized Product to Cart" to save this design with your order.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* View Both Designs Modal */}
      {showBothDesigns && (frontDesignUrl || backDesignUrl) && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4" onClick={() => setShowBothDesigns(false)}>
          <div className="relative max-w-4xl max-h-[90vh] bg-white rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setShowBothDesigns(false)}
              className="absolute -top-4 -right-4 bg-red-600 text-white rounded-full p-3 shadow-lg hover:bg-red-700 transition z-10"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            
            <h3 className="text-2xl font-bold text-gray-900 mb-2">Your Designs</h3>
            <p className="text-sm text-gray-600 mb-4">
              {bothDesignsIndex === 0 && frontDesignUrl ? '👕 FRONT DESIGN' : '🔄 BACK DESIGN'}
            </p>
            
            <div className="bg-gray-100 p-4 rounded-xl mb-4 flex items-center justify-center" style={{ minHeight: '500px' }}>
              <div className="relative" style={{ width: '400px', aspectRatio: '520/620' }}>
                {/* Design composite (already includes product image) */}
                <img 
                  src={bothDesignsIndex === 0 ? frontDesignUrl : backDesignUrl} 
                  alt={bothDesignsIndex === 0 ? 'Front Design' : 'Back Design'} 
                  className="w-full h-full object-contain rounded-lg shadow-xl"
                />
              </div>
            </div>
            
            <div className="flex gap-3 justify-center mb-4">
              {/* Left Arrow */}
              <button
                onClick={() => {
                  if (bothDesignsIndex === 0 && backDesignUrl) {
                    setBothDesignsIndex(1);
                  } else if (bothDesignsIndex === 1) {
                    setBothDesignsIndex(0);
                  }
                }}
                disabled={bothDesignsIndex === 0 && !backDesignUrl}
                className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Previous
              </button>

              {/* Download Button */}
              <a 
                href={bothDesignsIndex === 0 ? frontDesignUrl : backDesignUrl} 
                download={bothDesignsIndex === 0 ? 'front-design.png' : 'back-design.png'}
                className="px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download {bothDesignsIndex === 0 ? 'Front' : 'Back'}
              </a>

              {/* Right Arrow */}
              <button
                onClick={() => {
                  if (bothDesignsIndex === 0 && backDesignUrl) {
                    setBothDesignsIndex(1);
                  } else if (bothDesignsIndex === 1 && frontDesignUrl) {
                    setBothDesignsIndex(0);
                  }
                }}
                disabled={bothDesignsIndex === 1 && !frontDesignUrl}
                className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                Next
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setShowBothDesigns(false)}
                className="bg-gray-200 text-gray-800 px-6 py-3 rounded-lg font-bold hover:bg-gray-300 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Customize;

