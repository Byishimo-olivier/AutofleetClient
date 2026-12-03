import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { loadTrip } from "@/services/vehicleService";
import {
  ArrowLeft,
  Star,
  MapPin,
  Calendar,
  CreditCard,
  CheckCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { apiClient, API_BASE_URL, STATIC_BASE_URL } from "@/services/apiClient";
import { useSettings } from '@/contexts/SettingContxt';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from "@/components/ui/button";
import React from "react";

// Load Paystack script
declare global {
  interface Window {
    PaystackPop: any;
  }
}

// Move type/interface definitions outside the component
interface Vehicle {
  id: string;
  name: string;
  type: string;
  status: string;
  img: string;
  images?: string[] | string;
  listing_type: string;
  selling_price?: number;
  price?: number;
  rating?: number;
  reviews?: number;
  description?: string;
  make?: string;
  model?: string;
  color?: string;
  location_address?: string;
  locationAddress?: string;
  locationLat?: number;
  locationLng?: number;
  owner_phone?: string;
  ownerPhone?: string;
}

type PaymentMethod = "mobile" | "card";

interface BookingData {
  customerId: any;
  vehicle_id: string | undefined;
  pickup_location: string;
  pickup_date: string;
  return_date: string;
  payment_method: PaymentMethod;
  total_price: number;
  transaction_ref?: string;
  telephone?: string;
}

export default function VehicleDetails() {
  const { vehicleId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const vehicleFromState = location.state?.vehicle;

  const [vehicle, setVehicle] = useState<Vehicle | null>(vehicleFromState || null);
  const [loading, setLoading] = useState(!vehicleFromState);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // Booking form state
  const todayStr = new Date().toISOString().split('T')[0];
  // Trip chosen on the vehicle details page (state, or sessionStorage after a login redirect)
  const trip = location.state?.trip ?? loadTrip(vehicleId);
  const [pickupLocation, setPickupLocation] = useState(trip?.pickupLocation || "");
  const [pickupDate, setPickupDate] = useState(trip?.pickupDate || todayStr); // Default to today
  const [returnDate, setReturnDate] = useState(trip?.returnDate || todayStr); // Default to today
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("mobile");
  const [cardNumber, setCardNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [securityCode, setSecurityCode] = useState("");
  const [telephone, setTelephone] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [txNonce, setTxNonce] = useState(0);
  const [isPendingPayment, setIsPendingPayment] = useState(false);
  const [showUSSDModal, setShowUSSDModal] = useState(false);
  const [ussdPhone, setUSSDPhone] = useState("");

  const { settings, formatPrice, t } = useSettings();
  const { user } = useAuth();

  // Helper functions moved up to fix hoisting/declaration issues
  const calculateTotalDays = () => {
    if (!pickupDate || !returnDate) return 0;
    const start = new Date(pickupDate);
    const end = new Date(returnDate);
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays || 1; // Ensure at least 1 day for rentals
  };

  const calculateTotalPrice = () => {
    const days = calculateTotalDays();
    if (!vehicle) return 0;
    const isForSale = vehicle.listing_type === "sale";
    if (isForSale) return vehicle.selling_price || 0;
    const daily = vehicle.price ?? (vehicle as any).daily_rate ?? 0;
    const numericDaily = typeof daily === "string" ? parseFloat(daily) : daily;
    return days * (Number.isFinite(numericDaily) ? numericDaily : 0);
  };

  // Paypack Config
  const paypackConfig = React.useMemo(() => {
    const amount = calculateTotalPrice();

    return {
      amount,
      email: user?.email || 'customer@autofleet.com',
      applicationId: import.meta.env.VITE_PAYPACK_APPLICATION_ID || '',
      reference: `autofleet-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
    };
  }, [user, calculateTotalPrice()]);

  const handlePaypackPayment = async () => {
    const amount = calculateTotalPrice();

    if (amount <= 0) {
      setErrorMessage("Total price must be greater than 0");
      return;
    }

    // Check if user is logged in - also check localStorage as fallback
    let currentUser = user;
    if (!currentUser) {
      const storedUser = localStorage.getItem('autofleet_user');
      if (storedUser) {
        currentUser = JSON.parse(storedUser);
      }
    }

    if (!currentUser || !currentUser.email) {
      setErrorMessage("Please ensure you are logged in");
      return;
    }

    // Validate phone number for mobile money
    if (!telephone || telephone.trim().length < 10) {
      setErrorMessage("Please enter a valid phone number (e.g., 0788123456)");
      return;
    }

    setLoading(true);
    
    try {
      // Step 1: Create the booking first
      const bookingResponse = await apiClient.post('/bookings', {
        vehicle_id: vehicleId,
        pickup_location: pickupLocation,
        pickup_date: pickupDate,
        return_date: returnDate,
        payment_method: paymentMethod, // Use the selected payment method (mobile or card)
        total_price: amount,
        telephone: telephone
      });

      let bookingId;
      type BookingResponseData = {
        id?: string;
        data?: { id?: string };
        booking?: { id?: string };
        [key: string]: any;
      };
      const bookingData = bookingResponse.data as BookingResponseData;
      if (bookingData) {
        // Extract booking ID from response
        if (bookingData.id) {
          bookingId = bookingData.id;
        } else if (bookingData.data && bookingData.data.id) {
          bookingId = bookingData.data.id;
        } else if (bookingData.booking && bookingData.booking.id) {
          bookingId = bookingData.booking.id;
        }
      }

      if (!bookingId) {
        throw new Error('Failed to create booking - no booking ID returned');
      }

      console.log("✅ Booking created with ID:", bookingId);

      // Step 2: Now initiate payment with the booking ID
      await initializePaypackPayment(bookingId, amount, telephone);
    } catch (error) {
      console.error("Booking creation error:", error);
      setErrorMessage("Failed to create booking: " + (error as any).message);
      setLoading(false);
    }
  };

  const initializePaypackPayment = async (bookingId: string, amount: number, phone: string) => {
    try {
      // Format phone number: ensure it starts with 250 for Rwanda
      let phoneNumber = phone.trim().replace(/\s+/g, '');
      if (phoneNumber.startsWith('+')) {
        phoneNumber = phoneNumber.substring(1);
      }
      if (phoneNumber.startsWith('00')) {
        phoneNumber = phoneNumber.substring(2);
      }
      if (phoneNumber.startsWith('0')) {
        phoneNumber = '250' + phoneNumber.substring(1);
      } else if (!phoneNumber.startsWith('250')) {
        phoneNumber = '250' + phoneNumber;
      }
      if (!/^2507\d{8}$/.test(phoneNumber)) {
        setErrorMessage("Invalid phone number. Use 0788123456 or +250788123456.");
        setLoading(false);
        return;
      }

      console.log("🔐 Initiating Paypack payment:", {
        booking_id: bookingId,
        amount,
        phone: phoneNumber,
        currency: 'RWF'
      });

      // Call backend endpoint to initiate Paypack payment
      const response = await apiClient.post('/bookings/initiate-payment', {
        booking_id: bookingId,
        amount: amount,
        number: phoneNumber
      });

      console.log("Paypack initiate response:", response);

      if (response.success && response.data) {
        // Paypack cashin sends a USSD push to the phone - show modal to user
        setUSSDPhone(phoneNumber);
        setShowUSSDModal(true);
        setIsPendingPayment(true);
        
        // Store booking ID and transaction reference for verification
        localStorage.setItem('pending_booking_id', bookingId);
        const ref = (response.data as { reference?: string; transaction_id?: string })?.reference || (response.data as { transaction_id?: string })?.transaction_id || '';
        localStorage.setItem('pending_transaction_ref', ref);
        
        setLoading(false);
      } else {
        setErrorMessage("Failed to initiate Paypack payment: " + (response.message || 'Unknown error'));
        setLoading(false);
      }
    } catch (error) {
      console.error("Paypack payment error:", error);
      setErrorMessage("Failed to open payment gateway: " + (error as any).message);
      setLoading(false);
    }
  };

  const verifyPaypackPayment = async () => {
    try {
      setLoading(true);
      
      const bookingId = localStorage.getItem('pending_booking_id');
      const transactionRef = localStorage.getItem('pending_transaction_ref');

      if (!bookingId || !transactionRef) {
        setErrorMessage("Missing payment details. Please try again.");
        setLoading(false);
        return;
      }

      console.log("🔍 Verifying payment:", { bookingId, transactionRef });

      // Call verify payment endpoint
      const response = await apiClient.post('/bookings/verify-payment', {
        transaction_ref: transactionRef,
        booking_id: bookingId
      });

      console.log("Payment verification response:", response);

      // Safely check for status property
      const statusConfirmed =
        response.data &&
        typeof response.data === 'object' &&
        'status' in response.data &&
        (response.data as { status?: string }).status === 'confirmed';

      if (response.success || statusConfirmed) {
        setSuccessMessage("✅ Payment verified! Your booking is confirmed.");
        setIsPendingPayment(false);
        
        // Clear stored data
        localStorage.removeItem('pending_booking_id');
        localStorage.removeItem('pending_transaction_ref');
        
        // Redirect to bookings page after 2 seconds
        setTimeout(() => {
          navigate('/bookings');
        }, 2000);
      } else {
        setErrorMessage("Payment verification failed. Please try again or contact support.");
      }
    } catch (error) {
      console.error("Payment verification error:", error);
      setErrorMessage("Failed to verify payment: " + (error as any).message);
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentSuccess = async (reference: string) => {
    try {
      setLoading(true);
      const isForSale = vehicle?.listing_type === "sale";

      // Get current user - check both context and localStorage
      let currentUser = user;
      if (!currentUser) {
        const storedUser = localStorage.getItem('autofleet_user');
        if (storedUser) {
          currentUser = JSON.parse(storedUser);
        }
      }

      if (!currentUser?.id) {
        throw new Error('User not authenticated');
      }

      // Create booking first
      const bookingResponse = await apiClient.post('/bookings', {
        vehicle_id: vehicleId,
        pickup_location: pickupLocation,
        pickup_date: pickupDate,
        return_date: isForSale ? returnDate : returnDate, // For sale, this is purchase, not dates
        payment_method: 'paystack',
        total_amount: calculateTotalPrice(),
        customer_id: currentUser.id,
      });

      let bookingId;
      if (bookingResponse.data && typeof bookingResponse.data === 'object') {
        bookingId = (bookingResponse.data as { id?: string }).id;
        if (!bookingId && 'booking' in bookingResponse.data && typeof (bookingResponse.data as any).booking === 'object') {
          bookingId = ((bookingResponse.data as any).booking as { id?: string }).id;
        }
      }
      console.log("Booking created:", bookingId);

      // Verify payment
      const verifyResponse = await apiClient.post('/bookings/verify-payment', {
        transaction_ref: reference,
        booking_id: bookingId,
      });

      if (
        verifyResponse.data &&
        typeof verifyResponse.data === 'object' &&
        'success' in verifyResponse.data &&
        (verifyResponse.data as { success?: boolean }).success
      ) {
        setSuccessMessage("Payment successful! Your booking is confirmed.");
        setTimeout(() => {
          navigate('/bookings');
        }, 2000);
      }
    } catch (error: any) {
      console.error("Payment verification error:", error);
      setErrorMessage(error.response?.data?.message || "Payment verification failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!vehicleFromState && vehicleId) {
      fetchVehicleDetails();
    }
  }, [vehicleId, vehicleFromState]);

  const fetchVehicleDetails = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(`/vehicles/${vehicleId}`);
      if (res && res.success && res.data) {
        const v = res.data as Partial<Vehicle> & { location_lat?: number; location_lng?: number };
        setVehicle({
          ...v,
          locationLat: v.locationLat !== undefined && v.locationLat !== null
            ? Number(v.locationLat)
            : v.location_lat !== undefined && v.location_lat !== null
              ? Number(v.location_lat)
              : undefined,
          locationLng: v.locationLng !== undefined && v.locationLng !== null
            ? Number(v.locationLng)
            : v.location_lng !== undefined && v.location_lng !== null
              ? Number(v.location_lng)
              : undefined,
        } as Vehicle);
        console.log('Fetched vehicle:', {
          locationLat: v.locationLat ?? v.location_lat,
          locationLng: v.locationLng ?? v.location_lng,
          raw: v
        });
      }
    } catch (error) {
      console.error("Error fetching vehicle:", error);
    }
    setLoading(false);
  };

  // Helper function to open Google Maps navigation
  const openGoogleMapsNavigation = (lat: number, lng: number) => {
    if (
      lat === undefined || lat === null ||
      lng === undefined || lng === null ||
      isNaN(Number(lat)) || isNaN(Number(lng))
    ) {
      alert('GPS coordinates are not available for this vehicle.');
      return;
    }
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    window.open(url, '_blank');
  };

  const getImageUrl = (img: string | undefined): string => {
    if (!img) return 'https://placehold.co/600x400?text=No+Image';
    if (img.startsWith("http://") || img.startsWith("https://")) return img;
    const normalizedImg = img.startsWith("/") ? img : `/${img}`;
    return `${STATIC_BASE_URL}${normalizedImg}`;
  };

  const parseVehicleImages = (images: string[] | string | undefined): string[] => {
    try {
      if (Array.isArray(images)) return images;
      if (images && typeof images === 'string' && images.trim() !== '') {
        try {
          const parsed = JSON.parse(images);
          return Array.isArray(parsed) ? parsed : [images];
        } catch {
          return images.split(',').map(img => img.trim()).filter(Boolean);
        }
      }
      return [];
    } catch (e) {
      console.error('Error parsing vehicle images:', e);
      return [];
    }
  };


  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const isForSale = vehicle?.listing_type === "sale";
    if (!pickupLocation || (!isForSale && (!pickupDate || !returnDate))) {
      setErrorMessage("Please fill in all required fields");
      return;
    }

    // Check if user is logged in - also check localStorage as fallback
    let currentUser = user;
    if (!currentUser) {
      const storedUser = localStorage.getItem('autofleet_user');
      if (storedUser) {
        currentUser = JSON.parse(storedUser);
      }
    }

    if (!currentUser || !currentUser.email) {
      setErrorMessage("Please ensure you are logged in");
      return;
    }

    // 1) Record the request so the owner can confirm it from their dashboard
    let bookingRef = "";
    try {
      const res: any = await apiClient.post('/bookings', {
        vehicle_id: vehicleId || vehicle?.id,
        pickup_location: pickupLocation,
        pickup_date: isForSale ? undefined : pickupDate,
        return_date: isForSale ? undefined : returnDate,
      });
      if (!res?.success) throw new Error(res?.message || "Booking request failed");
      bookingRef = String(res.data?.booking?.id || "").slice(-6).toUpperCase();
    } catch (err: any) {
      setErrorMessage(err?.message || "We couldn't send your booking request. Please try again.");
      return;
    }

    // 2) Optionally open WhatsApp so the customer can message the owner directly
    const ownerPhone = vehicle.owner_phone || vehicle.ownerPhone;
    if (!ownerPhone) {
      setSuccessMessage(`Request sent${bookingRef ? ` (ref ${bookingRef})` : ""}. The owner will confirm it — track it in My bookings.`);
      return;
    }

    const normalizedPhone = ownerPhone.replace(/[^\d+]/g, '').replace(/^\+/, '');
    const whatsappPhone = normalizedPhone.startsWith('0')
      ? `250${normalizedPhone.slice(1)}`
      : normalizedPhone;
    const vehicleName = vehicle.name || `${vehicle.make || ''} ${vehicle.model || ''}`.trim();
    const bookingType = isForSale ? 'purchase' : 'rental';
    const message = [
      `Hello, I am interested in a ${bookingType} for your ${vehicleName}${vehicle.color ? ` (${vehicle.color})` : ''}.`,
      `Pickup location: ${pickupLocation}`,
      !isForSale ? `Pickup date: ${pickupDate}` : '',
      !isForSale ? `Return date: ${returnDate}` : '',
      bookingRef ? `Booking reference: ${bookingRef}` : '',
      `I've sent the request on AutoFleet Hub — please confirm it there.`
    ].filter(Boolean).join('\n');

    window.open(`https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    setSuccessMessage(`Request sent${bookingRef ? ` (ref ${bookingRef})` : ""}. WhatsApp opened so you can message the owner — track it in My bookings.`);
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${settings.darkMode ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-900'}`}>
        <div className="text-xl">Loading vehicle details...</div>
      </div>
    );
  }

  if (!vehicle) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${settings.darkMode ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-900'}`}>
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2">Vehicle Not Found</h2>
          <button
            onClick={() => navigate("/home")}
            className="text-blue-600 hover:underline"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const vehicleImages = parseVehicleImages(vehicle.images);
  const allImages = [vehicle.img, ...vehicleImages].filter(Boolean);
  const currentImage = allImages[currentImageIndex] || vehicle.img;
  const isForSale = vehicle.listing_type === "sale";

  return (
    <div className={`min-h-screen pb-12 ${settings.darkMode ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-900'}`}>
      {/* Header */}
      <div className={`shadow-sm sticky top-0 z-10 ${settings.darkMode ? 'bg-gray-800' : 'bg-white'}`}>
        <div className="max-w-7xl mx-auto px-4 py-4">
          <button
            onClick={() => navigate(-1)}
            className={`flex items-center gap-2 transition ${settings.darkMode ? 'text-gray-300 hover:text-white' : 'text-gray-600 hover:text-gray-800'}`}
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-medium">Back</span>
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Vehicle Details */}
          <div className="lg:col-span-2">
            <div className={`rounded-2xl shadow-lg overflow-hidden ${settings.darkMode ? 'bg-gray-800' : 'bg-white'}`}>
              {/* Image Gallery */}
              <div className="relative">
                <img
                  src={getImageUrl(currentImage)}
                  alt={vehicle.name}
                  className="w-full h-96 object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://placehold.co/600x400?text=No+Image';
                  }}
                />

                {/* Image Navigation */}
                {allImages.length > 1 && (
                  <>
                    <button
                      onClick={() => setCurrentImageIndex((prev) =>
                        prev === 0 ? allImages.length - 1 : prev - 1
                      )}
                      className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow-lg transition"
                    >
                      <ChevronLeft className="w-6 h-6 text-gray-800" />
                    </button>
                    <button
                      onClick={() => setCurrentImageIndex((prev) =>
                        prev === allImages.length - 1 ? 0 : prev + 1
                      )}
                      className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow-lg transition"
                    >
                      <ChevronRight className="w-6 h-6 text-gray-800" />
                    </button>

                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
                      {allImages.map((_, idx) => (
                        <button
                          key={idx}
                          onClick={() => setCurrentImageIndex(idx)}
                          className={`h-2 rounded-full transition ${idx === currentImageIndex
                            ? "bg-white w-8"
                            : "bg-white/50 w-2"
                            }`}
                        />
                      ))}
                    </div>

                    <div className="absolute top-4 right-4 bg-black/50 text-white px-3 py-1 rounded-full text-sm">
                      {currentImageIndex + 1} / {allImages.length}
                    </div>
                  </>
                )}
              </div>

              {/* Vehicle Info */}
              <div className="p-8">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h1 className={`text-2xl font-bold mb-2 ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                      {vehicle.name}
                    </h1>
                    <p className="text-lg text-blue-600 font-semibold">{vehicle.type}</p>
                  </div>
                  <span
                    className={`px-4 py-2 rounded-full text-sm font-bold ${vehicle.status === "Available"
                      ? "bg-green-100 text-green-700"
                      : (vehicle.status === "Rented" || vehicle.status === "Sold")
                        ? "bg-red-100 text-red-700"
                        : "bg-yellow-100 text-yellow-700"
                      }`}
                  >
                    {vehicle.status}
                  </span>
                </div>

                {/* Rating */}
                <div className="flex items-center gap-3 mb-6">
                  <div className="flex items-center gap-1">
                    <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                    <span className={`font-bold ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                      {vehicle.rating || 4.7}
                    </span>
                  </div>
                  <span className={settings.darkMode ? 'text-gray-400' : 'text-gray-500'}>
                    ({vehicle.reviews || 120} reviews)
                  </span>
                </div>

                {/* Vehicle Features */}
                <div className={`border-t pt-6 ${settings.darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                  <h3 className={`text-lg font-bold mb-4 ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                    Vehicle Features
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                        <span className="text-blue-600 font-bold">❄️</span>
                      </div>
                      {(() => {
                        // Always use locationLat/locationLng, fallback to location_lat/location_lng
                        const lat = vehicle.locationLat !== undefined && vehicle.locationLat !== null
                          ? vehicle.locationLat
                          : (vehicle as any).location_lat;
                        const lng = vehicle.locationLng !== undefined && vehicle.locationLng !== null
                          ? vehicle.locationLng
                          : (vehicle as any).location_lng;
                        const valid = lat !== undefined && lat !== null &&
                          lng !== undefined && lng !== null &&
                          !isNaN(Number(lat)) && !isNaN(Number(lng));
                        return valid ? (
                          <button
                            className={`${settings.darkMode ? 'text-white hover:text-blue-400' : 'text-gray-700 hover:text-blue-600'} transition-colors duration-200 font-medium text-left`}
                            onClick={() => openGoogleMapsNavigation(Number(lat), Number(lng))}
                          >
                            GPS Navigation
                          </button>
                        ) : (
                          <span className={settings.darkMode ? 'text-gray-500' : 'text-gray-400'}>
                            GPS not available
                          </span>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                        <span className="text-green-600 font-bold">🔄</span>
                      </div>
                      <span className={settings.darkMode ? 'text-gray-300' : 'text-gray-700'}>
                        Automatic
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                        <span className="text-purple-600 font-bold">🔊</span>
                      </div>
                      <span className={settings.darkMode ? 'text-gray-300' : 'text-gray-700'}>
                        Bluetooth
                      </span>
                    </div>
                  </div>
                </div>

                {/* Description */}
                {vehicle.description && (
                  <div className={`border-t pt-6 mt-6 ${settings.darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                    <h3 className={`text-lg font-bold mb-3 ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                      Description
                    </h3>
                    <p className={`leading-relaxed ${settings.darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      {vehicle.description}
                    </p>
                  </div>
                )}

                {/* Location Section */}
                {(vehicle.locationAddress || vehicle.location_address || (vehicle.locationLat !== undefined && vehicle.locationLng !== undefined)) && (
                  <div className={`border-t pt-6 mt-6 ${settings.darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                    <h3 className={`text-lg font-bold mb-3 ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                      Vehicle Location
                    </h3>
                    <div className="space-y-3">
                      {(vehicle.locationAddress || vehicle.location_address) && (
                        <div className="flex items-start gap-3">
                          <MapPin className="w-5 h-5 text-blue-600 mt-1 flex-shrink-0" />
                          <p className={`${settings.darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                            {vehicle.locationAddress || vehicle.location_address}
                          </p>
                        </div>
                      )}
                      {vehicle.locationLat !== undefined && vehicle.locationLng !== undefined &&
                        !isNaN(Number(vehicle.locationLat !== undefined && vehicle.locationLat !== null ? vehicle.locationLat : (vehicle as any).location_lat)) &&
                        !isNaN(Number(vehicle.locationLng !== undefined && vehicle.locationLng !== null ? vehicle.locationLng : (vehicle as any).location_lng)) && (
                          <button
                            onClick={() => {
                              const lat = vehicle.locationLat !== undefined && vehicle.locationLat !== null ? vehicle.locationLat : (vehicle as any).location_lat;
                              const lng = vehicle.locationLng !== undefined && vehicle.locationLng !== null ? vehicle.locationLng : (vehicle as any).location_lng;
                              openGoogleMapsNavigation(Number(lat), Number(lng));
                            }}
                            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition flex items-center justify-center gap-2"
                          >
                            <MapPin className="w-5 h-5" />
                            Get Directions to Vehicle
                            <span className="ml-2 text-xs font-mono">[
                              {Number(vehicle.locationLat !== undefined && vehicle.locationLat !== null ? vehicle.locationLat : (vehicle as any).location_lat).toFixed(6)},
                              {Number(vehicle.locationLng !== undefined && vehicle.locationLng !== null ? vehicle.locationLng : (vehicle as any).location_lng).toFixed(6)}
                              ]</span>
                          </button>
                        )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Booking Form */}
          <div className="lg:col-span-1">
            <div className={`rounded-2xl shadow-lg p-6 sticky top-24 ${settings.darkMode ? 'bg-gray-800' : 'bg-white'}`}>
              <h2 className={`text-xl font-bold mb-6 ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                {isForSale ? "Purchase This Vehicle" : "Book This Vehicle"}
              </h2>

              <form onSubmit={handleBooking} className="space-y-4">
                {/* Pickup Location */}
                <div>
                  <label className={`block text-sm font-medium mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                    Pickup Location
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      className={`w-full pl-10 pr-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${settings.darkMode
                        ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400'
                        : 'bg-white border-gray-300 text-gray-900 placeholder-gray-500'
                        }`}
                      placeholder="Enter pickup location"
                      required
                    />
                  </div>
                </div>

                {/* Dates - only show for rent */}
                {!isForSale && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={`block text-sm font-medium mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                        Pickup Date
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input
                          type="date"
                          value={pickupDate}
                          onChange={(e) => setPickupDate(e.target.value)}
                          className={`w-full pl-10 pr-2 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${settings.darkMode
                            ? 'bg-gray-700 border-gray-600 text-white'
                            : 'bg-white border-gray-300 text-gray-900'
                            }`}
                          required
                        />
                      </div>
                    </div>
                    <div>
                      <label className={`block text-sm font-medium mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                        Return Date
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input
                          type="date"
                          value={returnDate}
                          onChange={(e) => setReturnDate(e.target.value)}
                          className={`w-full pl-10 pr-2 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${settings.darkMode
                            ? 'bg-gray-700 border-gray-600 text-white'
                            : 'bg-white border-gray-300 text-gray-900'
                            }`}
                          required
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Price Summary */}
                <div className={`rounded-lg p-4 space-y-2 ${settings.darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                  {!isForSale && (
                    <div className="flex justify-between text-sm">
                      <span className={settings.darkMode ? 'text-gray-400' : 'text-gray-600'}>
                        Total Days:
                      </span>
                      <span className={`font-semibold ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                        {calculateTotalDays()} days
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className={settings.darkMode ? 'text-gray-400' : 'text-gray-600'}>
                      {isForSale ? "Vehicle Price:" : "Daily Rate:"}
                    </span>
                    <span className={`font-semibold ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                      {formatPrice(isForSale ? vehicle.selling_price || 0 : (vehicle.price ?? (vehicle as any).daily_rate ?? 0))}{!isForSale && "/day"}
                    </span>
                  </div>
                  <div className={`border-t pt-2 mt-2 ${settings.darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                    <div className="flex justify-between">
                      <span className={`font-bold ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                        Total Price:
                      </span>
                      <span className="font-bold text-green-600 text-xl">
                        {formatPrice(calculateTotalPrice())}
                      </span>
                    </div>
                    {paymentMethod === 'mobile' && settings.currency === 'USD' && (
                      <div className="flex justify-between mt-1 text-xs font-medium text-blue-600">
                        <span>Converted to RWF:</span>
                        <span>₣{(calculateTotalPrice() * 1400).toLocaleString()} (approx.)</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Payment controls are retained below for later activation. */}
                {false && <>
                {/* Payment Method */}
                <div>
                  <label className={`block text-sm font-medium mb-3 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                    Payment Method
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("mobile")}
                      className={`py-3 px-4 rounded-lg border-2 font-medium transition ${paymentMethod === "mobile"
                        ? "border-blue-600 bg-blue-50 text-blue-600"
                        : `border-gray-300 hover:border-gray-400 ${settings.darkMode
                          ? 'bg-gray-700 text-gray-300 border-gray-600'
                          : 'bg-white text-gray-700'
                        }`
                        }`}
                    >
                      Mobile Money
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("card")}
                      className={`py-3 px-4 rounded-lg border-2 font-medium transition ${paymentMethod === "card"
                        ? "border-blue-600 bg-blue-50 text-blue-600"
                        : `border-gray-300 hover:border-gray-400 ${settings.darkMode
                          ? 'bg-gray-700 text-gray-300 border-gray-600'
                          : 'bg-white text-gray-700'
                        }`
                        }`}
                    >
                      Card
                    </button>
                  </div>

                  {/* Test Mode hint */}
                  {import.meta.env.MODE === 'development' && (
                    <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      <strong>🧪 Test Mode:</strong> Use Card for instant test.
                      Card: <code>4187427415564246</code> | CVV: <code>828</code> | Exp: <code>09/32</code> | PIN: <code>12345</code>
                    </div>
                  )}
                </div>

                {/* Payment Details */}
                {paymentMethod === "mobile" && (
                  <div>
                    <label className={`block text-sm font-medium mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                      Telephone
                    </label>
                    <input
                      type="tel"
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${settings.darkMode
                        ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400'
                        : 'bg-white border-gray-300 text-gray-900 placeholder-gray-500'
                        }`}
                      placeholder="Enter phone number"
                      required
                    />
                  </div>
                )}

                {/* Card payment fields */}
                {paymentMethod === "card" && (
                  <div className="space-y-3">
                    <div>
                      <label className={`block text-sm font-medium mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                        Card number
                      </label>
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${settings.darkMode
                          ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400'
                          : 'bg-white border-gray-300 text-gray-900 placeholder-gray-500'
                          }`}
                        placeholder="1234 5678 9012 3456"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={`block text-sm font-medium mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                          Expiry date
                        </label>
                        <input
                          type="text"
                          value={expiryDate}
                          onChange={(e) => setExpiryDate(e.target.value)}
                          className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${settings.darkMode
                            ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400'
                            : 'bg-white border-gray-300 text-gray-900 placeholder-gray-500'
                            }`}
                          placeholder="MM/YY"
                        />
                      </div>
                      <div>
                        <label className={`block text-sm font-medium mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                          Security code
                        </label>
                        <input
                          type="password"
                          value={securityCode}
                          onChange={(e) => setSecurityCode(e.target.value)}
                          className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${settings.darkMode
                            ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400'
                            : 'bg-white border-gray-300 text-gray-900 placeholder-gray-500'
                            }`}
                          placeholder="CVV"
                        />
                      </div>
                    </div>
                    <div className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${settings.darkMode ? 'bg-blue-900/20 border-blue-800 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-700'}`}>
                      <CreditCard className="w-4 h-4 flex-shrink-0" />
                      <span>Your card is processed securely by Flutterwave. We never store your card details.</span>
                    </div>
                  </div>
                )}
                </>}

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-3 pt-4">
                  <button
                    type="submit"
                    className={`font-semibold py-3 rounded-lg transition flex items-center justify-center gap-2 ${vehicle.status === "Rented" || vehicle.status === "Sold"
                      ? "bg-gray-400 cursor-not-allowed text-white"
                      : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                    disabled={vehicle.status === "Rented" || vehicle.status === "Sold"}
                  >
                    <CheckCircle className="w-5 h-5" />
                    {vehicle.status === "Rented" ? "RENTED" : vehicle.status === "Sold" ? "SOLD" : "Message Owner on WhatsApp"}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="bg-gray-400 hover:bg-gray-500 text-white font-semibold py-3 rounded-lg transition"
                  >
                    Cancel
                  </button>
                </div>

                {/* Error Message */}
                {errorMessage && (
                  <div className="mt-4 text-center">
                    <span className="text-red-500 text-sm font-medium">
                      {errorMessage}
                    </span>
                  </div>
                )}

                {/* Success Message */}
                {successMessage && (
                  <div className="mt-4 text-center">
                    <span className="text-green-600 text-sm font-medium">
                      {successMessage}
                    </span>
                    {isPendingPayment && (
                      <div className="mt-4 flex gap-3 justify-center">
                        <Button
                          onClick={verifyPaypackPayment}
                          disabled={loading}
                          className="bg-green-600 hover:bg-green-700"
                        >
                          {loading ? "Verifying..." : "✅ Verify Payment"}
                        </Button>
                        <Button
                          onClick={() => {
                            setSuccessMessage("");
                            setIsPendingPayment(false);
                            setShowUSSDModal(false);
                            localStorage.removeItem('pending_booking_id');
                            localStorage.removeItem('pending_transaction_ref');
                          }}
                          variant="outline"
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* USSD payment modal retained for later activation. */}
      {false && showUSSDModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className={`${settings.darkMode ? 'bg-gray-800' : 'bg-white'} rounded-lg p-8 max-w-md w-full mx-4 shadow-2xl`}>
            <div className="text-center">
              <div className="mb-4 text-4xl">📱</div>
              <h2 className={`text-xl font-bold mb-3 ${settings.darkMode ? 'text-white' : 'text-gray-800'}`}>
                Check Your Phone
              </h2>
              <p className={`text-lg mb-2 ${settings.darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                A payment confirmation message has been sent to:
              </p>
              <p className={`text-xl font-semibold mb-4 ${settings.darkMode ? 'text-blue-400' : 'text-blue-600'}`}>
                {ussdPhone}
              </p>
              <div className={`bg-blue-50 dark:bg-blue-900 rounded-lg p-4 mb-4 text-left ${settings.darkMode ? 'bg-gray-700' : ''}`}>
                <p className={`${settings.darkMode ? 'text-gray-300' : 'text-gray-700'} text-sm font-medium mb-2`}>
                  📲 What to do next:
                </p>
                <ol className={`list-decimal list-inside space-y-1 text-sm ${settings.darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
                  <li>Look for a USSD prompt on your phone</li>
                  <li>A pop-up message will appear with payment details</li>
                  <li>Enter your PIN to confirm the payment</li>
                  <li>Once confirmed, click "Verify Payment" below</li>
                </ol>
              </div>
              <p className={`text-xs mb-6 ${settings.darkMode ? 'text-gray-500' : 'text-gray-500'}`}>
                ⏱️ This usually takes 10-30 seconds
              </p>
              <Button
                onClick={() => {
                  verifyPaypackPayment();
                }}
                disabled={loading}
                className="w-full bg-green-600 hover:bg-green-700 mb-3"
              >
                {loading ? "Verifying Payment..." : "✅ Payment Confirmed"}
              </Button>
              <Button
                onClick={() => {
                  setShowUSSDModal(false);
                  setIsPendingPayment(false);
                  localStorage.removeItem('pending_booking_id');
                  localStorage.removeItem('pending_transaction_ref');
                }}
                variant="outline"
                className="w-full"
              >
                Cancel Payment
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>

  );
};

