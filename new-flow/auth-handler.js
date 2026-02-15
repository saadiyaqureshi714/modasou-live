// ========================================
// MODASOU AUTHENTICATION HANDLER
// Complete auth system for new database
// ========================================

// Supabase Configuration
const SUPABASE_URL = 'gztneesmxwfhdmhqikel.supabase.co'; // Replace with your Supabase URL
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd6dG5lZXNteHdmaGRtaHFpa2VsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjcxNjAzNDAsImV4cCI6MjA4MjczNjM0MH0.iWDtkljuQLZFQeLvBrJHVyXNfpu4bJOvvVab3G0eOsA'; // Replace with your anon key

// Initialize Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ========================================
// AUTHENTICATION FUNCTIONS
// ========================================

/**
 * Check if email already exists in database
 * @param {string} email - Email to check
 * @returns {Promise<boolean>} - True if exists, false otherwise
 */
async function checkEmailExists(email) {
    try {
        const { data, error } = await supabase
            .rpc('check_email_exists', { p_email: email });
        
        if (error) {
            console.error('Error checking email:', error);
            return false;
        }
        
        return data;
    } catch (error) {
        console.error('Error checking email:', error);
        return false;
    }
}

/**
 * Create new customer account
 * @param {object} userData - User data {email, password, full_name, phone}
 * @returns {Promise<object>} - Created user data or error
 */
async function createAccount(userData) {
    try {
        const { email, password, full_name, phone } = userData;
        
        // Hash password using bcrypt (client-side)
        const bcrypt = dcodeIO.bcrypt;
        const salt = bcrypt.genSaltSync(10);
        const password_hash = bcrypt.hashSync(password, salt);
        
        // Insert into customers-new table
        const { data, error } = await supabase
            .from('customers-new')
            .insert([
                {
                    email: email,
                    password_hash: password_hash,
                    full_name: full_name,
                    phone: phone
                }
            ])
            .select()
            .single();
        
        if (error) {
            console.error('Signup error:', error);
            return { success: false, error: error.message };
        }
        
        console.log('✅ Account created:', data);
        return { success: true, user: data };
        
    } catch (error) {
        console.error('Signup error:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Login with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Promise<object>} - User data or error
 */
async function loginWithPassword(email, password) {
    try {
        // Get user from database
        const { data: userData, error: fetchError } = await supabase
            .from('customers-new')
            .select('*')
            .eq('email', email)
            .single();
        
        if (fetchError || !userData) {
            return { success: false, error: 'Invalid email or password' };
        }
        
        // Verify password using bcrypt
        const bcrypt = dcodeIO.bcrypt;
        const isValid = bcrypt.compareSync(password, userData.password_hash);
        
        if (!isValid) {
            return { success: false, error: 'Invalid email or password' };
        }
        
        // Update last login
        await supabase
            .from('customers-new')
            .update({ last_login: new Date().toISOString() })
            .eq('id', userData.id);
        
        console.log('✅ Login successful:', userData);
        
        // Return user data (without password hash)
        const { password_hash, ...userWithoutPassword } = userData;
        return { success: true, user: userWithoutPassword };
        
    } catch (error) {
        console.error('Login error:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get user data by email
 * @param {string} email - User email
 * @returns {Promise<object>} - User data or null
 */
async function getUserByEmail(email) {
    try {
        const { data, error } = await supabase
            .rpc('get_user_by_email', { p_email: email });
        
        if (error || !data || data.length === 0) {
            return null;
        }
        
        return data[0];
    } catch (error) {
        console.error('Error fetching user:', error);
        return null;
    }
}

/**
 * Check if user is currently logged in
 * @returns {object|null} - User data or null
 */
function getCurrentUser() {
    const userId = localStorage.getItem('modasou_user_id_new');
    const userEmail = localStorage.getItem('modasou_user_email_new');
    const userName = localStorage.getItem('modasou_user_name_new');
    const userPhone = localStorage.getItem('modasou_user_phone_new');
    
    if (!userId || !userEmail) {
        return null;
    }
    
    return {
        id: userId,
        email: userEmail,
        full_name: userName,
        phone: userPhone
    };
}

/**
 * Save user session to localStorage
 * @param {object} userData - User data to save
 */
function saveUserSession(userData) {
    localStorage.setItem('modasou_user_id_new', userData.id);
    localStorage.setItem('modasou_user_email_new', userData.email);
    localStorage.setItem('modasou_user_name_new', userData.full_name);
    localStorage.setItem('modasou_user_phone_new', userData.phone);
    
    console.log('✅ User session saved');
}

/**
 * Clear user session (logout)
 */
function clearUserSession() {
    localStorage.removeItem('modasou_user_id_new');
    localStorage.removeItem('modasou_user_email_new');
    localStorage.removeItem('modasou_user_name_new');
    localStorage.removeItem('modasou_user_phone_new');
    
    console.log('✅ User session cleared');
}

/**
 * Logout user
 */
function logout() {
    clearUserSession();
    window.location.href = 'index.html';
}

// ========================================
// ORDER FUNCTIONS
// ========================================

/**
 * Create new order in database
 * @param {object} orderData - Order data
 * @returns {Promise<object>} - Created order or error
 */
async function createOrder(orderData) {
    try {
        // Generate order ID
        const { data: orderIdData } = await supabase
            .rpc('generate_order_id');
        
        const orderId = orderIdData || `MODASOU_${Math.floor(1000 + Math.random() * 9000)}`;
        
        // Prepare order data
        const order = {
            order_id: orderId,
            customer_id: orderData.customerId,
            customer_email: orderData.customerEmail,
            session_id: orderData.sessionId,
            
            // Delivery details
            delivery_name: orderData.customerName,
            delivery_phone: orderData.phone,
            delivery_address: orderData.address,
            delivery_pincode: orderData.pincode,
            
            // Pickup schedule
            pickup_date: orderData.pickupDate,
            pickup_time: orderData.pickupTime,
            
            // Fabric data
            top_meter: orderData.fabricData?.topMeter || null,
            top_cm: orderData.fabricData?.topCm || null,
            bottom_meter: orderData.fabricData?.bottomMeter || null,
            bottom_cm: orderData.fabricData?.bottomCm || null,
            lining_preference: orderData.fabricData?.lining || null,
            designer_note: orderData.fabricData?.designerNote || null,
            
            // Media URLs
            fabric_video_url: orderData.fabricData?.videoUrl || null,
            design_image_url: orderData.designData?.designUrl || null,
            google_image_url: orderData.googleData?.googleImageUrl || null,
            
            // Status
            status: 'pending',
            payment_status: 'pending',
            amount: 0.00
        };
        
        // Insert order
        const { data, error } = await supabase
            .from('orders-new')
            .insert([order])
            .select()
            .single();
        
        if (error) {
            console.error('Order creation error:', error);
            return { success: false, error: error.message };
        }
        
        // Update customer total orders
        await supabase.rpc('increment', {
            table_name: 'customers-new',
            row_id: orderData.customerId,
            column_name: 'total_orders'
        });
        
        console.log('✅ Order created:', data);
        return { success: true, order: data };
        
    } catch (error) {
        console.error('Order creation error:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get all orders for a customer
 * @param {string} customerId - Customer UUID
 * @returns {Promise<array>} - Array of orders
 */
async function getCustomerOrders(customerId) {
    try {
        const { data, error } = await supabase
            .from('orders-new')
            .select('*')
            .eq('customer_id', customerId)
            .order('created_at', { ascending: false });
        
        if (error) {
            console.error('Error fetching orders:', error);
            return [];
        }
        
        return data || [];
    } catch (error) {
        console.error('Error fetching orders:', error);
        return [];
    }
}

/**
 * Get single order by order ID
 * @param {string} orderId - Order ID (e.g., MODASOU_1234)
 * @returns {Promise<object|null>} - Order data or null
 */
async function getOrderById(orderId) {
    try {
        const { data, error } = await supabase
            .from('orders-new')
            .select('*')
            .eq('order_id', orderId)
            .single();
        
        if (error) {
            console.error('Error fetching order:', error);
            return null;
        }
        
        return data;
    } catch (error) {
        console.error('Error fetching order:', error);
        return null;
    }
}

// ========================================
// UTILITY FUNCTIONS
// ========================================

/**
 * Validate email format
 * @param {string} email - Email to validate
 * @returns {boolean} - True if valid
 */
function isValidEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

/**
 * Validate phone number (10 digits)
 * @param {string} phone - Phone number to validate
 * @returns {boolean} - True if valid
 */
function isValidPhone(phone) {
    const re = /^\d{10}$/;
    return re.test(phone);
}

/**
 * Validate password strength
 * @param {string} password - Password to validate
 * @returns {object} - {valid: boolean, message: string}
 */
function validatePassword(password) {
    if (password.length < 6) {
        return { valid: false, message: 'Password must be at least 6 characters' };
    }
    return { valid: true, message: 'Password is valid' };
}

// ========================================
// EXPORT FUNCTIONS (for use in HTML files)
// ========================================

window.ModaSouAuth = {
    // Auth functions
    checkEmailExists,
    createAccount,
    loginWithPassword,
    getUserByEmail,
    getCurrentUser,
    saveUserSession,
    clearUserSession,
    logout,
    
    // Order functions
    createOrder,
    getCustomerOrders,
    getOrderById,
    
    // Utility functions
    isValidEmail,
    isValidPhone,
    validatePassword
};

console.log('✅ ModaSou Auth Handler loaded');