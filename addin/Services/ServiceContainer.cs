using System;
using System.Collections.Generic;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Simple service container for dependency injection
    /// </summary>
    public class ServiceContainer : IDisposable
    {
        private static ServiceContainer _instance;
        private static readonly object _lockObject = new object();

        private readonly Dictionary<Type, object> _services;
        private readonly Dictionary<Type, Func<object>> _factories;

        public static ServiceContainer Instance
        {
            get
            {
                if (_instance == null)
                {
                    lock (_lockObject)
                    {
                        if (_instance == null)
                        {
                            _instance = new ServiceContainer();
                        }
                    }
                }
                return _instance;
            }
        }

        private ServiceContainer()
        {
            _services = new Dictionary<Type, object>();
            _factories = new Dictionary<Type, Func<object>>();

            RegisterDefaultServices();
        }

        /// <summary>
        /// Registers a service instance
        /// </summary>
        /// <typeparam name="T">Service type</typeparam>
        /// <param name="instance">Service instance</param>
        public void Register<T>(T instance)
        {
            _services[typeof(T)] = instance;
        }

        /// <summary>
        /// Registers a service factory
        /// </summary>
        /// <typeparam name="T">Service type</typeparam>
        /// <param name="factory">Factory function</param>
        public void Register<T>(Func<T> factory)
        {
            _factories[typeof(T)] = () => factory();
        }

        /// <summary>
        /// Gets a service instance
        /// </summary>
        /// <typeparam name="T">Service type</typeparam>
        /// <returns>Service instance</returns>
        public T GetService<T>()
        {
            var type = typeof(T);

            // Check if we have a registered instance
            if (_services.TryGetValue(type, out var instance))
            {
                return (T)instance;
            }

            // Check if we have a factory
            if (_factories.TryGetValue(type, out var factory))
            {
                var newInstance = factory();
                _services[type] = newInstance; // Cache the instance
                return (T)newInstance;
            }

            throw new InvalidOperationException($"Service of type {type.Name} is not registered");
        }

        /// <summary>
        /// Tries to get a service instance
        /// </summary>
        /// <typeparam name="T">Service type</typeparam>
        /// <param name="service">Service instance (output)</param>
        /// <returns>True if service was found</returns>
        public bool TryGetService<T>(out T service)
        {
            try
            {
                service = GetService<T>();
                return true;
            }
            catch
            {
                service = default(T);
                return false;
            }
        }

        /// <summary>
        /// Registers default services
        /// </summary>
        private void RegisterDefaultServices()
        {
            // Register logging service as singleton
            Register<ILoggingService>(() => new LoggingService());

            // Register configuration service as singleton
            Register<IConfigurationService>(() => new ConfigurationService());

            // Register PowerPoint interop service (requires logging service only)
            Register<IPowerPointInteropService>(() =>
                new PowerPointInteropService(GetService<ILoggingService>()));

            // Register formatting service (requires logging service)
            Register<IFormattingService>(() =>
                new FormattingService(GetService<ILoggingService>()));

            // Register slide analysis service (requires multiple services)
            Register<ISlideAnalysisService>(() =>
                new SlideAnalysisService(
                    GetService<IPowerPointInteropService>(),
                    GetService<ILoggingService>(),
                    GetService<IFormattingService>(),
                    GetService<ITableService>()));

            // Register concrete class as well for direct access
            Register<SlideAnalysisService>(() =>
                (SlideAnalysisService)GetService<ISlideAnalysisService>());

            // Register table service (requires multiple services)
            Register<ITableService>(() =>
                new TableService(
                    GetService<IPowerPointInteropService>(),
                    GetService<ILoggingService>(),
                    GetService<IFormattingService>()));

            // Register chart service (requires PowerPoint interop and logging)
            Register<IChartService>(() =>
                new ChartService(
                    GetService<IPowerPointInteropService>(),
                    GetService<ILoggingService>()));

            // Register the main PowerPointService (requires all other services)
            Register<PowerPointService>(() =>
                new PowerPointService(
                    GetService<IPowerPointInteropService>(),
                    GetService<ISlideAnalysisService>(),
                    GetService<ITableService>(),
                    GetService<IFormattingService>(),
                    GetService<ILoggingService>(),
                    GetService<IConfigurationService>()));
        }

        /// <summary>
        /// Resets the service container (useful for testing)
        /// </summary>
        public void Reset()
        {
            lock (_lockObject)
            {
                _services.Clear();
                _factories.Clear();
                RegisterDefaultServices();
            }
        }

        public void Dispose()
        {
            // Dispose of disposable services
            foreach (var service in _services.Values)
            {
                if (service is IDisposable disposable)
                {
                    try
                    {
                        disposable.Dispose();
                    }
                    catch (Exception ex)
                    {
                        System.Diagnostics.Debug.WriteLine($"Error disposing service {service.GetType().Name}: {ex.Message}");
                    }
                }
            }

            _services.Clear();
            _factories.Clear();
        }
    }
}
