const User = require('../models/User');

const getPremiumStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('isPremium premiumExpiry');
    
    res.json({
      isPremium: user.isPremium,
      premiumExpiry: user.premiumExpiry,
      hasActiveSubscription: user.isPremium && user.premiumExpiry > new Date()
    });
  } catch (error) {
    console.error('Get premium status error:', error);
    res.status(500).json({ message: 'Server error fetching premium status' });
  }
};

const subscribePremium = async (req, res) => {
  try {
    // In a real application, you would process payment here
    // For demo purposes, we'll just set premium status
    
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 1); // 1 month from now
    
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { 
        isPremium: true, 
        premiumExpiry: expiryDate,
        updatedAt: Date.now()
      },
      { new: true }
    ).select('-password');

    res.json({
      message: 'Premium subscription activated successfully',
      user,
      expiryDate
    });
  } catch (error) {
    console.error('Subscribe premium error:', error);
    res.status(500).json({ message: 'Server error activating premium' });
  }
};

const cancelPremium = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { 
        isPremium: false, 
        premiumExpiry: null,
        updatedAt: Date.now()
      },
      { new: true }
    ).select('-password');

    res.json({
      message: 'Premium subscription cancelled successfully',
      user
    });
  } catch (error) {
    console.error('Cancel premium error:', error);
    res.status(500).json({ message: 'Server error cancelling premium' });
  }
};

module.exports = {
  getPremiumStatus,
  subscribePremium,
  cancelPremium
};