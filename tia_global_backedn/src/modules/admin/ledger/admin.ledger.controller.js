const AdminLedgerService = require('./admin.ledger.service');

exports.getFeePayments = async (req, res, next) => {
  try {
    const { stats, targetYear, monthNames, chartSeries, feesCollection, transactions } =
      await AdminLedgerService.getFeePayments({ query: req.query, req });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Fee payments retrieved successfully',
      data: {
        overview: stats,
        stats,
        summary: stats,
        chart: {
          year: targetYear,
          labels: monthNames,
          series: chartSeries,
          data: feesCollection,
        },
        chart_data: feesCollection,
        fees_collection: feesCollection,
        monthly_collection: feesCollection,
        transactions,
        invoices: transactions,
        payments: transactions,
      },
      overview: stats,
      stats,
      summary: stats,
      chart_data: feesCollection,
      fees_collection: feesCollection,
      transactions,
      invoices: transactions,
    });
  } catch (error) {
    return next(error);
  }
};

exports.updatePaymentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, paymentMethod } = req.body;

    const data = await AdminLedgerService.updatePaymentStatus({ id, status, paymentMethod });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: `Fee payment status updated to ${status.toUpperCase()} successfully`,
      data,
    });
  } catch (error) {
    return next(error);
  }
};
